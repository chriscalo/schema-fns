import { fromDatabase, createTables } from "#/tables.js";
import { hashColumn } from "#/examples/fields/computed-hash.js";
import { ChangedElsewhereError, NotFoundError } from "./errors.js";
import { readNotes, writeNotes } from "./notes.js";

/**
 * Where operations get entities and save them. It's the only part that knows
 * that a version is a hash, and that submissions have a table.
 */
export class DatabaseStore {
  #Model;
  #name;
  #engine;
  #database;
  
  constructor({ Model, engine, database }) {
    Object.assign(this, bindMethods(this));
    this.#Model = Model;
    this.#name = Model.name;
    this.#engine = engine;
    this.#database = database;
  }
  
  async list() {
    const rows = await this.#query(`select * from ${this.#table} order by id`);
    return rows.map((row) => this.#toEntity(row));
  }
  
  async get(id) {
    const [ row ] = await this.#query(
      `select * from ${this.#table} where id = ${this.#write(id)}`,
    );
    if (!row) throw new NotFoundError();
    return this.#toEntity(row);
  }
  
  async save(entity) {
    return await this.#inTransaction(async () => {
      const { version, submissionID } = readNotes(entity);
      const savedID = await this.#findSubmission(submissionID);
      if (savedID) return await this.get(savedID);
      
      const row = entity.id === null ?
        await this.#insert(entity) :
        await this.#replace(entity, version);
      await this.#keepSubmission(submissionID, row.id);
      return this.#toEntity(row);
    });
  }
  
  async delete(entity) {
    await this.#inTransaction(async () => {
      const { version, submissionID } = readNotes(entity);
      if (await this.#findSubmission(submissionID)) return;
      const [ row ] = await this.#query(
        `delete from ${this.#table} ` +
        `where ${this.#matching(entity.id, version)} returning id`,
      );
      if (!row) await this.#explain(entity.id);
      await this.#keepSubmission(submissionID, row.id);
    });
  }
  
  /** What leaves the server: the record, and what the store needs beside it. */
  toMessage(entity) {
    const { version } = readNotes(entity);
    return { record: entity.toJSON(), metadata: { version } };
  }
  
  fromMessage(operation) {
    return ({ record, metadata }) => {
      const values = operation === "delete" ?
        record :
        this.#check(this.#Model[`${operation}Schema`], record);
      const entity = new this.#Model(values);
      const given = Object.keys(values);
      writeNotes(entity, { ...metadata, given });
      return entity;
    };
  }
  
  get #table() {
    return this.#engine.quote(this.#name);
  }
  
  #check(schema, record) {
    const { valid, value, error } = schema.validate(record);
    if (valid) return value;
    throw Object.assign(error, { expose: true });
  }
  
  #toEntity({ hash, ...row }) {
    const record = fromDatabase(this.#Model, row);
    const entity =
      new this.#Model(this.#Model.recordSchema.assert(record).value);
    writeNotes(entity, { version: hash });
    return entity;
  }
  
  async #insert(entity) {
    const values = Object.entries(this.#valuesIn(entity))
      .filter(([ name ]) => name !== "id");
    const names = values.map(([ name ]) => this.#engine.quote(name));
    const written = values.map(([ , value ]) => this.#write(value));
    const [ row ] = await this.#query(
      `insert into ${this.#table} (${names.join(", ")}) ` +
      `values (${written.join(", ")}) returning *`,
    );
    return row;
  }
  
  // Compares and saves in one step, so nothing can change in between.
  async #replace(entity, version) {
    const { given } = readNotes(entity);
    const changes = Object.entries(this.#valuesIn(entity))
      .filter(([ name ]) => name !== "id" && (!given || given.includes(name)))
      .map(([ name, value ]) => {
        return `${this.#engine.quote(name)} = ${this.#write(value)}`;
      });
    const [ row ] = await this.#query(
      `update ${this.#table} set ${changes.join(", ")} ` +
      `where ${this.#matching(entity.id, version)} returning *`,
    );
    return row ?? await this.#explain(entity.id);
  }
  
  #matching(id, version) {
    return `id = ${this.#write(id)} and hash = ${this.#write(version ?? "")}`;
  }
  
  // No row matched, so it's either gone or different.
  async #explain(id) {
    const newer = await this.get(id);
    throw new ChangedElsewhereError(this.toMessage(newer));
  }
  
  async #findSubmission(id) {
    if (!id) return undefined;
    const [ submission ] = await this.#query(
      `select saved_id from submission where id = ${this.#write(id)}`,
    );
    return submission?.saved_id;
  }
  
  async #keepSubmission(id, savedID) {
    if (!id) return;
    await this.#database.run(
      `insert into submission (id, saved_id) ` +
      `values (${this.#write(id)}, ${this.#write(String(savedID))});`,
    );
  }
  
  #valuesIn(entity) {
    const names = Object.keys(this.#Model.describe().fields);
    return Object.fromEntries(names.map((name) => [name, entity[name]]));
  }
  
  #write(value) {
    return this.#engine.literal(value);
  }
  
  async #query(sql) {
    return await this.#database.query(`${sql};`);
  }
  
  async #inTransaction(action) {
    await this.#database.run("begin;");
    try {
      const result = await action();
      await this.#database.run("commit;");
      return result;
    } catch (error) {
      await this.#database.run("rollback;");
      throw error;
    }
  }
};

/** Each model's table, with its hash, and the table of submissions. */
export function createStoreTables(models, engine) {
  const tables = Object.entries(models).map(([ name, Model ]) => {
    const firstLine = `create table ${engine.quote(name)} (\n`;
    return createTables({ [name]: Model }, engine)
      .replace(firstLine, `${firstLine}  ${hashColumn(Model, engine)},\n`);
  });
  return [
    ...tables,
    "create table submission (\n" +
    "  id text primary key,\n  saved_id text not null\n);",
  ].join("\n\n");
};

// So that an operation can use a method as a step, such as `store.get`
function bindMethods(store) {
  const names = [
    "list", "get", "save", "delete", "toMessage", "fromMessage",
  ];
  return Object.fromEntries(names.map((name) => {
    return [name, store[name].bind(store)];
  }));
}
