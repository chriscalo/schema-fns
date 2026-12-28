import { fromDatabase, createTables } from "#/tables.js";
import { hashColumn } from "#/examples/fields/computed-hash.js";
import { ChangedElsewhereError, NotFoundError } from "./errors.js";

/**
 * A model's records, in a database. It's the only part that knows about SQL,
 * that a version is a hash, and that submissions have a table.
 */
export function createDatabaseRecords(Model, { engine, database }) {
  const table = engine.quote(Model.name);
  const { fields } = Model.describe();
  
  return {
    async list() {
      const rows = await query(`select * from ${table} order by id`);
      return rows.map(toMessage);
    },
    
    get,
    
    async create({ record, metadata }) {
      return await once(metadata, async () => {
        const values = toColumns(record);
        const names = values.map(({ column }) => column).join(", ");
        const written = values.map(({ value }) => value).join(", ");
        const [ row ] = await query(
          `insert into ${table} (${names}) values (${written}) returning *`,
        );
        return row;
      });
    },
    
    // Compares and saves in one step, so nothing can change in between.
    async update({ record, metadata }) {
      return await once(metadata, async () => {
        const changes = toColumns(record)
          .map(({ column, value }) => `${column} = ${value}`);
        const [ row ] = await query(
          `update ${table} set ${changes.join(", ")} ` +
          `where ${matching(record, metadata)} returning *`,
        );
        return row ?? await explain(record.id);
      });
    },
    
    async delete({ record, metadata }) {
      await once(metadata, async () => {
        const [ row ] = await query(
          `delete from ${table} ` +
          `where ${matching(record, metadata)} returning *`,
        );
        return row ?? await explain(record.id);
      }, { isDelete: true });
    },
  };
  
  async function get(id) {
    const [ row ] =
      await query(`select * from ${table} where id = ${write(id)}`);
    if (!row) throw new NotFoundError();
    return toMessage(row);
  }
  
  function matching({ id }, { version = "" }) {
    return `id = ${write(id)} and hash = ${write(version)}`;
  }
  
  // No row matched, so it's either gone or different.
  async function explain(id) {
    throw new ChangedElsewhereError(await get(id));
  }
  
  /** Does something only if this submission hasn't already done it. */
  async function once({ submissionID }, action, { isDelete = false } = {}) {
    return await inTransaction(async () => {
      const [ done ] = await query(
        `select saved_id from submission where id = ${write(submissionID)}`,
      );
      if (done) return isDelete ? undefined : await get(done.saved_id);
      
      const row = await action();
      await query(
        "insert into submission (id, saved_id) " +
        `values (${write(submissionID)}, ${write(String(row.id))})`,
      );
      return toMessage(row);
    });
  }
  
  async function inTransaction(action) {
    await database.run("begin;");
    try {
      const result = await action();
      await database.run("commit;");
      return result;
    } catch (error) {
      await database.run("rollback;");
      throw error;
    }
  }
  
  function toMessage({ hash, ...row }) {
    const { value } = Model.recordSchema.assert(fromDatabase(Model, row));
    return { record: new Model(value).toJSON(), metadata: { version: hash } };
  }
  
  function toColumns(record) {
    return Object.keys(fields)
      .filter((name) => !fields[name].identifier && record[name] !== undefined)
      .map((name) => {
        return { column: engine.quote(name), value: write(record[name]) };
      });
  }
  
  function write(value) {
    return engine.literal(value);
  }
  
  async function query(sql) {
    return await database.query(`${sql};`);
  }
};

/** Each model's table, with its hash, and the table of submissions. */
export function createAllTables(models, engine) {
  const tables = models.map((Model) => {
    const firstLine = `create table ${engine.quote(Model.name)} (\n`;
    return createTables({ [Model.name]: Model }, engine)
      .replace(firstLine, `${firstLine}  ${hashColumn(Model, engine)},\n`);
  });
  return [
    ...tables,
    "create table submission (\n" +
    "  id text primary key,\n  saved_id text not null\n);",
  ].join("\n\n");
};
