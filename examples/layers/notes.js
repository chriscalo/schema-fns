// What a repository remembers about an entity. Only the repository reads it.
// The entity doesn't know that it's there.

// A symbol, and not a WeakMap, so that it's also found through a Vue proxy.
const notes = Symbol("repository's notes");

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
