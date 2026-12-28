// What a store remembers about an entity. Only the store that wrote the notes
// reads them. The entity doesn't know that it has any.

// A symbol, and not a WeakMap, so that it's also found through a Vue proxy.
const notes = Symbol("store's notes");

export function readNotes(entity) {
  return entity[notes] ?? {};
};

export function writeNotes(entity, value) {
  Object.defineProperty(entity, notes, {
    value: Object.freeze(value),
    configurable: true,
    enumerable: false,
  });
};
