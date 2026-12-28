import { operation } from "#/examples/goal/operation.js";

/**
 * The operations that every kind of entity has. `beforeSave` is for what the
 * app does to an entity on its way in, such as setting the date it was created.
 */
export function entityOperations(store, { beforeSave = () => {} } = {}) {
  return {
    list: operation(store.list, (entities) => entities.map(store.toMessage)),
    get: operation(store.get, store.toMessage),
    create: operation(store.fromMessage("create"), save, store.toMessage),
    update: operation(store.fromMessage("update"), save, store.toMessage),
    delete: operation(store.fromMessage("delete"), store.delete),
  };
  
  async function save(entity) {
    await beforeSave(entity);
    return await store.save(entity);
  }
};
