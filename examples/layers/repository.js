import { ValidationError, ValidationAggregateError } from "#/schema.js";
import { ChangedElsewhereError, NoReplyError } from "./errors.js";
import { readNotes, writeNotes } from "./notes.js";

/**
 * Where an app gets its entities, and where it saves them:
 * 
 *     const goal = await repository.get(Goal, id);
 *     goal.name = "Car";
 *     await repository.save(goal);
 * 
 * It's the same in a browser and in Node.js. Only `source` is different: it's
 * where the records really are. It has `list`, `get`, `create`, `update`, and
 * `delete` for each model, under the same name as in `models`.
 */
export class Repository {
  #recordsOf;
  #saving = new Map();
  
  constructor({ models, source }) {
    // By the class itself, because a build can change the name of a class.
    this.#recordsOf = new Map(
      Object.entries(models).map(([ name, Model ]) => [Model, source[name]]),
    );
  }
  
  async list(Model) {
    const messages = await this.#recordsFor(Model).list();
    return messages.map((message) => open(Model, message));
  }
  
  async get(Model, id) {
    return open(Model, await this.#recordsFor(Model).get(id));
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
    const started =
      readNotes(entity).record ?? new entity.constructor().toJSON();
    return changedFields(entity, started).length > 0;
  }
  
  #recordsFor(Model) {
    const records = this.#recordsOf.get(Model);
    if (records) return records;
    throw new TypeError(`${Model.name} isn't one of the repository's models.`);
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
    const submission = notes.unanswered ?? prepare(entity, newOperation);
    const { operation, message } = submission;
    
    let reply;
    try {
      reply = await this.#recordsFor(entity.constructor)[operation](message);
    } catch (error) {
      if (error instanceof NoReplyError) {
        writeNotes(entity, { ...notes, unanswered: submission });
        throw error;
      }
      writeNotes(entity, { ...notes, unanswered: undefined });
      if (error.name !== "ChangedElsewhereError") throw error;
      const fields = takeIn(entity, error.newer, notes.record);
      throw Object.assign(new ChangedElsewhereError(), { fields });
    }
    if (operation === "delete") {
      writeNotes(entity, { key: notes.key, isDeleted: true });
    } else {
      takeIn(entity, reply, message.record);
    }
  }
};

function open(Model, { record, metadata }) {
  const { value } = Model.outputSchema.assert(record);
  const entity = new Model(value);
  writeNotes(entity, { record, version: metadata.version });
  return entity;
}

function prepare(entity, operation) {
  const { version, record: started } = readNotes(entity);
  const record = operation === "delete" ?
    { id: started.id } :
    checkedValues(entity, operation, started);
  const metadata = { submissionID: crypto.randomUUID(), version };
  return { operation, message: { record, metadata } };
}

function checkedValues(entity, operation, started = {}) {
  const Model = entity.constructor;
  const names = Model.fieldsFor(operation);
  const fixed = changedFields(entity, started)
    .filter((name) => !names.includes(name) || name === "id");
  if (fixed.length > 0) {
    throw new ValidationAggregateError(fixed.map((name) => {
      return new ValidationError({
        message: `${name} can't be changed`, path: [name],
      });
    }));
  }
  const values = names.map((name) => [name, entity[name]]);
  return Model[`${operation}Schema`].assert(Object.fromEntries(values)).value;
}

/**
 * Takes in a newer record, and keeps whatever has been changed here since
 * `started`. Returns the names of the fields that were changed elsewhere.
 */
function takeIn(entity, { record, metadata }, started) {
  const changedHere = changedFields(entity, started);
  for (const [ name, value ] of Object.entries(record)) {
    if (!changedHere.includes(name)) entity[name] = value;
  }
  const { key } = readNotes(entity);
  writeNotes(entity, { key, record, version: metadata.version });
  return changedFields(record, started);
}

function changedFields(values, started) {
  return Object.keys(started)
    .filter((name) => values[name] !== started[name]);
}
