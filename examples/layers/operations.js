import { operation } from "#/examples/goal/operation.js";

/**
 * The operations that every model has: a source that checks what it's sent, and
 * runs the app's own steps. `beforeSave` gets the whole entity on its way in,
 * such as to set the date it was created.
 */
export function createOperations(Model, records, { beforeSave } = {}) {
  return {
    list: operation(records.list),
    get: operation(records.get),
    create: operation(check("create"), prepare, records.create),
    update: operation(check("update"), withTheRest, prepare, records.update),
    delete: operation(records.delete),
  };
  
  function check(name) {
    return function checkRecord({ record, metadata }) {
      const { valid, value, error } = Model[`${name}Schema`].validate(record);
      if (valid) return { record: value, metadata };
      throw Object.assign(error, { expose: true });
    };
  }
  
  // The fields that can't be updated aren't sent.
  async function withTheRest({ record, metadata }) {
    const { record: current } = await records.get(record.id);
    return { record: { ...current, ...record }, metadata };
  }
  
  async function prepare({ record, metadata }) {
    const entity = new Model(record);
    await beforeSave?.(entity);
    return { record: { ...entity }, metadata };
  }
};
