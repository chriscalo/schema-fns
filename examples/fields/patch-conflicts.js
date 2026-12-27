// Works out whether a patch can be saved after someone else has changed the
// record. The patch comes with the values that its fields started with.

/**
 * Returns the names of the fields that conflict. A field conflicts when it was
 * changed in both places, to different values. So does a field that a rule
 * ties to one in the patch: two dates that depend on each other are changed
 * together or not at all.
 */
export function findConflicts(Model, { started, changes, current }) {
  const rules = Object.values(Model.describe().rules);
  const names = new Set(Object.keys(changes));
  for (const name of Object.keys(changes)) {
    for (const { first, second } of rules) {
      if (name === first || name === second) names.add(first).add(second);
    }
  }
  return Array.from(names).filter(function isInConflict(name) {
    const wasChangedThere = current[name] !== started[name];
    const isSameChange = current[name] === changes[name];
    return wasChangedThere && !isSameChange;
  });
};
