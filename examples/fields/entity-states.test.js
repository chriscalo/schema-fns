import test from "node:test";
import assert from "node:assert/strict";
import { Entity } from "./entity-states.js";

const boat = { id: "1", name: "Boat" };

function check({ name }) {
  return name === "" ? ["name is required"] : [];
}

function newGoal() {
  return new Entity({ check, defaults: { name: "", notes: "" } });
}

function savedGoal() {
  return new Entity({ check, saved: boat });
}

test("creating a goal", function () {
  const goal = newGoal();
  assert.equal(goal.state, "empty");
  goal.values.notes = "Blue";
  assert.equal(goal.state, "has errors");
  goal.values.name = "Boat";
  assert.equal(goal.state, "ready");
  assert.equal(goal.submit().operation, "create");
  assert.equal(goal.state, "submitting");
  assert.throws(() => goal.submit());
  goal.succeed({ id: "1", name: "Boat", notes: "Blue" });
  assert.equal(goal.state, "saved");
  assert.equal(goal.values.id, "1");
});

test("editing a goal goes through the same states", function () {
  const goal = savedGoal();
  assert.equal(goal.state, "saved");
  goal.values.name = "";
  assert.equal(goal.state, "has errors");
  assert.throws(() => goal.submit());
  goal.values.name = "Boat";
  assert.equal(goal.state, "saved");
  goal.values.name = "Car";
  assert.equal(goal.state, "ready");
  assert.equal(goal.submit().operation, "update");
  goal.succeed({ id: "1", name: "Car" });
  assert.equal(goal.state, "saved");
});

test("typing while it's submitting isn't lost", function () {
  const goal = savedGoal();
  goal.values.name = "Car";
  goal.submit();
  goal.values.name = "Cargo";
  goal.succeed({ id: "1", name: "Car" });
  assert.equal(goal.values.name, "Cargo");
  assert.equal(goal.state, "ready");
});

test("a refusal lasts until something changes", function () {
  const goal = savedGoal();
  goal.values.name = "Car";
  goal.submit();
  goal.refuse("name is already taken");
  assert.equal(goal.state, "has errors");
  assert.deepEqual(goal.errors, ["name is already taken"]);
  goal.values.name = "Cargo";
  assert.equal(goal.state, "ready");
});

test("a lost reply is sent again as the same submission", function () {
  const goal = newGoal();
  goal.values.name = "Boat";
  const first = goal.submit();
  goal.loseReply();
  assert.equal(goal.state, "unconfirmed");
  goal.values.name = "Cargo";
  assert.deepEqual(goal.submit(), first);
  goal.succeed({ id: "1", name: "Boat", notes: "" });
  assert.equal(goal.values.name, "Cargo");
  assert.equal(goal.state, "ready");
});

test("deleting a goal", function () {
  const goal = savedGoal();
  goal.submit("delete");
  assert.equal(goal.state, "submitting");
  goal.succeed();
  assert.equal(goal.state, "deleted");
});
