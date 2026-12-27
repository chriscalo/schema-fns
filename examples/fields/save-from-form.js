// How a form saves an entity, and recovers when it's out of date.

/**
 * `send` takes a submission and returns the store's reply. When the store has a
 * different hash and yet none of the values are different, there's nothing for
 * a person to look at, so this starts from the newer record and sends again.
 * That happens when a new version of the app comes out while a form is open.
 */
export async function saveFromForm(entity, send) {
  await trySaving(entity, send);
  const hasNothingToShow =
    entity.state === "out of date" && entity.changedElsewhere.length === 0;
  if (!hasNothingToShow) return;
  
  entity.startFromNewer();
  await trySaving(entity, send);
};

async function trySaving(entity, send) {
  const { saved, newer } = await send(entity.submit());
  if (newer) entity.refuseAsOutOfDate(newer);
  else entity.succeed(saved);
}
