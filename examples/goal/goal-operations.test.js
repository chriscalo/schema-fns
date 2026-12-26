import { test } from "node:test";
import assert from "node:assert/strict";
import { Goal } from "./goal.combined.js";
import { createGoalOperations } from "./goal-operations.js";

test("a goal, from its first save to its last change", async function () {
  const goals = createGoalOperations({
    Goal,
    database: createDatabase(),
    today: () => "2026-12-26",
  });
  
  const created = await goals.create({
    accountID: "3",
    name: "Boat",
    startDate: "2027-01-01",
    targetDate: "2027-12-31",
    targetAmount: 5000,
  });
  const boat = {
    id: "1",
    accountID: "3",
    name: "Boat",
    startDate: "2027-01-01",
    startAmount: 0,
    targetDate: "2027-12-31",
    targetAmount: 5000,
    notes: null,
    createdOn: "2026-12-26",
  };
  assert.deepEqual(created, { ok: true, value: boat });
  assert.deepEqual(await goals.get("1"), { ok: true, value: boat });
  
  const patched = await goals.patch({ id: "1", targetAmount: 6000 });
  assert.deepEqual(patched.value, { ...boat, targetAmount: 6000 });
  
  const updated = await goals.update({
    id: "1",
    name: "Bigger boat",
    startDate: "2027-01-01",
    startAmount: 100,
    targetDate: "2028-12-31",
    targetAmount: 9000,
    notes: "With a cabin",
  });
  assert.deepEqual(updated.value, {
    ...boat,
    name: "Bigger boat",
    startAmount: 100,
    targetDate: "2028-12-31",
    targetAmount: 9000,
    notes: "With a cabin",
  });
  
  const tooEarly = await goals.patch({ id: "1", targetDate: "2026-06-01" });
  assert.equal(tooEarly.ok, false);
  assert.equal(tooEarly.error.expose, true);
  assert.deepEqual(await goals.get("1"), updated);
  
  const missing = await goals.patch({ id: "99", name: "Car" });
  assert.equal(missing.error.name, "NotFoundError");
});

function createDatabase() {
  const rows = new Map();
  return {
    async insert(goal) {
      const id = String(rows.size + 1);
      return this.replace({ ...goal, id });
    },
    async find(id) {
      return rows.get(id);
    },
    async replace(goal) {
      rows.set(goal.id, structuredClone(goal));
      return structuredClone(goal);
    },
  };
}
