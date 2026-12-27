import test from "node:test";
import assert from "node:assert/strict";
import { Entity } from "./entity-states.js";
import { saveFromForm } from "./save-from-form.js";

const boat = { id: "1", name: "Boat", amount: 5000 };

test("a new version while a form is open is no trouble", async function () {
  const goal = openForm(boat);
  
  // The new version has a due date, and nobody has filled one in.
  const store = storeWith({ ...boat, dueOn: null });
  goal.values.name = "Car";
  await saveFromForm(goal, store.send);
  
  assert.equal(goal.state, "saved");
  assert.equal(store.sendCount(), 2);
  assert.deepEqual(goal.values, { ...boat, name: "Car", dueOn: null });
});

test("someone else's change is shown, and nothing is saved", async function () {
  const goal = openForm(boat);
  const store = storeWith({ ...boat, amount: 8000 });
  goal.values.name = "Car";
  await saveFromForm(goal, store.send);
  
  assert.equal(goal.state, "out of date");
  assert.deepEqual(goal.changedElsewhere, ["amount"]);
  assert.equal(goal.values.name, "Car");
  assert.equal(store.sendCount(), 1);
  
  goal.startFromNewer();
  assert.deepEqual(goal.values, { ...boat, name: "Car", amount: 8000 });
  await saveFromForm(goal, store.send);
  assert.equal(goal.state, "saved");
});

test("it only tries again once", async function () {
  const goal = openForm(boat);
  let count = 0;
  goal.values.name = "Car";
  await saveFromForm(goal, async function refuse() {
    count += 1;
    return { newer: { record: boat, hash: `different ${count}` } };
  });
  assert.equal(count, 2);
  assert.equal(goal.state, "out of date");
});

function openForm(record) {
  return new Entity({
    check: () => [], hashOf: JSON.stringify,
    saved: { record, hash: JSON.stringify(record) },
  });
}

function storeWith(record) {
  let current = record;
  let count = 0;
  return {
    sendCount: () => count,
    send: async function send({ values, startedFrom }) {
      count += 1;
      const hash = JSON.stringify(current);
      if (startedFrom !== hash) return { newer: { record: current, hash } };
      current = values;
      return { saved: { record: current, hash: JSON.stringify(current) } };
    },
  };
}
