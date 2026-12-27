import test from "node:test";
import assert from "node:assert/strict";
import { types } from "node:util";
import * as functions from "./with-functions.js";
import * as classes from "./with-field-classes.js";

class FunctionGoal extends functions.Model {
  name = functions.title();
  targetAmount = functions.money({ min: 0 });
  #views = 0;
  
  get label() {
    return this.name.toUpperCase();
  }
  
  view() {
    this.#views += 1;
    return this.#views;
  }
  
  itself() {
    return this;
  }
}

class ClassGoal extends classes.Model {
  name = new classes.TitleField();
  targetAmount = new classes.MoneyField({ min: 0 });
  #views = 0;
  
  get label() {
    return this.name.toUpperCase();
  }
  
  view() {
    this.#views += 1;
    return this.#views;
  }
  
  itself() {
    return this;
  }
}

const record = { name: "Boat", targetAmount: 5000 };

for (const Goal of [FunctionGoal, ClassGoal]) {
  test(`${Goal.name} works like any other class`, function () {
    const goal = new Goal(record);
    assert.equal(goal.name, "Boat");
    assert.equal(goal.label, "BOAT");
    assert.equal(goal.view(), 1);
    assert.ok(goal instanceof Goal);
    assert.equal(goal.itself(), goal);
    assert.equal(JSON.stringify(goal), JSON.stringify(record));
    assert.equal(Goal.fields().name.maxLength, 191);
    assert.throws(() => new Goal({ ...record, targetAmount: -1 }), TypeError);
    
    goal.name = "Car";
    assert.equal(goal.label, "CAR");
    assert.equal(new Goal(record).name, "Boat");
  });
}

test("only a goal made with field classes is a Proxy", function () {
  assert.equal(types.isProxy(new FunctionGoal(record)), false);
  assert.equal(types.isProxy(new ClassGoal(record)), true);
  assert.deepEqual({ ...structuredClone(new FunctionGoal(record)) }, record);
  assert.throws(() => structuredClone(new ClassGoal(record)), {
    name: "DataCloneError",
  });
});

test("without a Proxy, a field class replaces the value", function () {
  class PlainModel {
    constructor(values) {
      Object.assign(this, values);
    }
  }
  class Goal extends PlainModel {
    name = new classes.TitleField();
  }
  assert.ok(new Goal(record).name instanceof classes.TitleField);
});
