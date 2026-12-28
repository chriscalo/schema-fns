import { ValidationError, ValidationAggregateError } from "#/schema.js";
import { ChangedElsewhereError, NoReplyError } from "./errors.js";
import { readNotes, writeNotes } from "./notes.js";

/**
 * Where a page gets entities and saves them. It handles versions, submissions,
 * and trying again, so that a page doesn't have to.
 * 
 * `operations` is what the server can do, such as `rpc.goal`.
 */
export class PageStore {
  #Model;
  #operations;
  #saving = new Map();
  
  constructor(Model, operations) {
    this.#Model = Model;
    this.#operations = operations;
  }
  
  async list() {
    const messages = await this.#operations.list();
    return messages.map((message) => this.#open(message));
  }
  
  async get(id) {
    return this.#open(await this.#operations.get(id));
  }
  
  /** Creates it or updates it. Saving twice at once saves it only once. */
  async save(entity) {
    return await this.#once(entity, () => this.#save(entity));
  }
  
  async delete(entity) {
    return await this.#once(entity, async () => {
      const { unanswered } = readNotes(entity);
      if (unanswered) await this.#submit(entity);
      if (unanswered?.operation !== "delete") {
        await this.#submit(entity, "delete");
      }
    });
  }
  
  /**
   * Where an entity is in its life, for a page that wants to show it: "new",
   * "changed", "saving", "unconfirmed", "saved", or "deleted". What's wrong
   * with its values is separate, in `entity.errors`.
   */
  stateOf(entity) {
    const { key, unanswered, record, isDeleted } = readNotes(entity);
    if (this.#saving.has(key)) return "saving";
    if (isDeleted) return "deleted";
    if (unanswered) return "unconfirmed";
    if (this.hasChanges(entity)) return "changed";
    return record ? "saved" : "new";
  }
  
  hasChanges(entity) {
    const { record = new this.#Model().toJSON() } = readNotes(entity);
    return this.#changedFields(entity, record).length > 0;
  }
  
  async #once(entity, action) {
    const key = readNotes(entity).key ?? Symbol("entity");
    if (this.#saving.has(key)) return await this.#saving.get(key);
    writeNotes(entity, { ...readNotes(entity), key });
    const promise = action();
    this.#saving.set(key, promise);
    try {
      return await promise;
    } finally {
      this.#saving.delete(key);
    }
  }
  
  async #save(entity) {
    // If no reply came last time, this first finds out what happened. Otherwise
    // it copies the values without waiting for anything, so that whatever is
    // typed after this isn't saved until the next time.
    if (readNotes(entity).unanswered) {
      await this.#submit(entity);
      if (!this.hasChanges(entity)) return;
    }
    
    const isNew = readNotes(entity).record === undefined;
    try {
      await this.#submit(entity, isNew ? "create" : "update");
    } catch (error) {
      // When nothing that a person could see is different, such as after a new
      // version of the app comes out, there's nothing to ask them about.
      const isInvisible =
        error instanceof ChangedElsewhereError && error.fields.length === 0;
      if (!isInvisible) throw error;
      await this.#submit(entity, "update");
    }
  }
  
  /** Sends a new submission, or the last one again if no reply came. */
  async #submit(entity, newOperation) {
    const notes = readNotes(entity);
    const submission =
      notes.unanswered ?? this.#prepare(entity, newOperation);
    const { operation, message } = submission;
    
    let reply;
    try {
      reply = await this.#operations[operation](message);
    } catch (error) {
      if (error instanceof NoReplyError) {
        writeNotes(entity, { ...notes, unanswered: submission });
        throw error;
      }
      writeNotes(entity, { ...notes, unanswered: undefined });
      if (error.name !== "ChangedElsewhereError") throw error;
      const fields = this.#takeIn(entity, error.newer, notes.record);
      throw Object.assign(new ChangedElsewhereError(), { fields });
    }
    if (operation === "delete") {
      writeNotes(entity, { key: notes.key, isDeleted: true });
    } else {
      this.#takeIn(entity, reply, message.record);
    }
  }
  
  #prepare(entity, operation) {
    const { version, record: started } = readNotes(entity);
    const record = operation === "delete" ?
      { id: started.id } :
      this.#check(entity, operation);
    const metadata = { submissionID: crypto.randomUUID(), version };
    return { operation, message: { record, metadata } };
  }
  
  #check(entity, operation) {
    const names = this.#Model.fieldsFor(operation);
    const { record: started = {} } = readNotes(entity);
    const fixed = this.#changedFields(entity, started)
      .filter((name) => !names.includes(name) || name === "id");
    if (fixed.length > 0) {
      throw new ValidationAggregateError(fixed.map((name) => {
        return new ValidationError({
          message: `${name} can't be changed`, path: [name],
        });
      }));
    }
    const values = names.map((name) => [name, entity[name]]);
    const schema = this.#Model[`${operation}Schema`];
    return schema.assert(Object.fromEntries(values)).value;
  }
  
  #open({ record, metadata }) {
    const { value } = this.#Model.outputSchema.assert(record);
    const entity = new this.#Model(value);
    writeNotes(entity, { record, version: metadata.version });
    return entity;
  }
  
  /**
   * Takes in a newer record, and keeps whatever the person has changed since
   * `started`. Returns the names of the fields that are different.
   */
  #takeIn(entity, { record, metadata }, started) {
    const changedHere = this.#changedFields(entity, started);
    const changedThere = this.#changedFields(record, started);
    for (const [ name, value ] of Object.entries(record)) {
      if (!changedHere.includes(name)) entity[name] = value;
    }
    const { key } = readNotes(entity);
    writeNotes(entity, { key, record, version: metadata.version });
    return changedThere;
  }
  
  #changedFields(values, started) {
    return Object.keys(started)
      .filter((name) => values[name] !== started[name]);
  }
};
