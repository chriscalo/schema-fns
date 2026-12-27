import test from "node:test";
import assert from "node:assert/strict";
import { model, title, postgresColumns } from "./lifecycle.js";

const Goal = model(class {
  name = title();
  #views = 0;
  
  get label() {
    return this.name.toUpperCase();
  }
  
  view() {
    this.#views += 1;
    return this.#views;
  }
});

test("one definition becomes a schema and a column", function () {
  assert.throws(() => Goal.validate({ name: "" }), {
    message: "name must have at least 1 character",
  });
  assert.deepEqual(Goal.describe(), {
    name: { minLength: 1, maxLength: 191 },
  });
  assert.deepEqual(postgresColumns(Goal), [
    "name varchar(191) not null check (char_length(name) >= 1)",
  ]);
});

test("a goal checks each value as it's assigned", function () {
  const goal = new Goal({ name: "Boat" });
  assert.throws(() => { goal.name = ""; }, {
    message: "name must have at least 1 character",
  });
  assert.equal(goal.name, "Boat");
  goal.name = "Car";
  assert.equal(goal.label, "CAR");
  assert.equal(goal.view(), 1);
  assert.throws(() => { goal.nmae = "Car"; }, TypeError);
  assert.throws(() => new Goal({ name: "" }), TypeError);
});

test("a goal can still be copied like an ordinary object", function () {
  const goal = new Goal({ name: "Boat" });
  assert.deepEqual({ ...goal }, { name: "Boat" });
  assert.equal(JSON.stringify(goal), '{"name":"Boat"}');
  assert.deepEqual({ ...structuredClone(goal) }, { name: "Boat" });
});
