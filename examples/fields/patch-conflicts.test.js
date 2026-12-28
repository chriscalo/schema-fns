import test from "node:test";
import assert from "node:assert/strict";
import { Goal } from "#/examples/goal/goal.js";
import { findConflicts } from "./patch-conflicts.js";

const started = {
  name: "Boat", notes: "", startDate: "2027-01-01", targetDate: "2027-12-31",
};

test("changes to different fields don't conflict", function () {
  assert.deepEqual(conflicts({ name: "Car" }, { notes: "Blue" }), []);
});

test("different changes to the same field conflict", function () {
  assert.deepEqual(conflicts({ name: "Car" }, { name: "Van" }), ["name"]);
});

test("the same change in both places doesn't conflict", function () {
  assert.deepEqual(conflicts({ name: "Car" }, { name: "Car" }), []);
});

test("changes to two fields that share a rule conflict", function () {
  assert.deepEqual(
    conflicts({ startDate: "2027-06-01" }, { targetDate: "2027-07-01" }),
    ["targetDate"],
  );
});

function conflicts(changes, changesThere) {
  const current = { ...started, ...changesThere };
  return findConflicts(Goal, { started, changes, current });
}
