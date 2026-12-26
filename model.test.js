import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Validator, ValidationError, required, optional, string, number, oneOf, type,
} from "#/schema.js";
import {
  Model, model, identifier, immutable, outputOnly, defaultsTo, datesInOrder,
  increasingOrEqual, IdentifierField, TextField, NumberField, DateField,
  DatesInOrder, sharedFields,
} from "#/model.js";
import { GoalModel as FunctionsModel } from
  "#/examples/goal/goal-model.functions.js";
import { GoalModel as ObjectModel } from "#/examples/goal/goal-model.object.js";
import { GoalModel as ClassModel } from "#/examples/goal/goal-model.class.js";

const styles = {
  functions: FunctionsModel,
  object: ObjectModel,
  class: ClassModel,
};

const newGoal = {
  accountID: 3,
  name: "Boat",
  startDate: "2027-01-01",
  targetDate: "2027-12-31",
  targetAmount: 5000,
};

const goal = {
  ...newGoal,
  id: 7,
  startAmount: 0,
  notes: "Used, under 20 feet",
  createdOn: "2026-12-26",
};

const { id, createdOn, accountID, ...editable } = goal;

for (const [ style, GoalModel ] of Object.entries(styles)) {
  test(`a model written as ${style}`, async function (t) {
    await t.test("creates, filling in what was left out", function () {
      assert.deepEqual(GoalModel.create(newGoal), {
        ...newGoal,
        startAmount: 0,
        notes: null,
      });
    });
    
    await t.test("rejects what a caller can't send in a create", function () {
      const input = { ...newGoal, id: 7, createdOn: "2026-12-26", nmae: "x" };
      assert.deepEqual(problems(GoalModel, "create", input), [
        "id: id is set by the server",
        "createdOn: createdOn is set by the server",
        "nmae: nmae isn't a field",
      ]);
    });
    
    await t.test("reports every problem at once, by field", function () {
      const input = { name: "", startDate: "2027-02-30", targetAmount: "50" };
      const paths = GoalModel.schemaFor("create").validate(input).errors
        .map((error) => error.path.join());
      assert.deepEqual(Array.from(new Set(paths)), [
        "accountID", "name", "startDate", "targetDate", "targetAmount",
      ]);
    });
    
    await t.test("replaces every editable field in an update", function () {
      const { notes, startAmount, ...input } = editable;
      assert.deepEqual(GoalModel.update(goal, { ...input, id, name: "Car" }), {
        ...goal,
        name: "Car",
        notes: null,
        startAmount: 0,
      });
    });
    
    await t.test("rejects an update with a field missing", function () {
      const { name, ...input } = editable;
      assert.deepEqual(problems(GoalModel, "update", input), [
        "id: id is required",
        "name: name is required",
      ]);
    });
    
    await t.test("rejects a change to what can't change", function () {
      const changes = { id, accountID: 4, createdOn: "2027-01-01" };
      for (const operation of ["update", "patch"]) {
        const input = { ...editable, ...changes };
        assert.deepEqual(problems(GoalModel, operation, input), [
          "accountID: accountID can't be changed",
          "createdOn: createdOn is set by the server",
        ]);
      }
    });
    
    await t.test("changes only the given fields in a patch", function () {
      const before = structuredClone(goal);
      assert.deepEqual(GoalModel.patch(goal, { id, targetAmount: 6000 }), {
        ...goal,
        targetAmount: 6000,
      });
      assert.deepEqual(goal, before);
    });
    
    await t.test("clears an optional field in a patch", function () {
      assert.equal(GoalModel.patch(goal, { id, notes: null }).notes, null);
    });
    
    await t.test("goes back to the default when it's cleared", function () {
      const saved = { ...goal, startAmount: 100 };
      const patched = GoalModel.patch(saved, { id, startAmount: null });
      assert.equal(patched.startAmount, 0);
    });
    
    await t.test("rejects a patch that clears a required field", function () {
      for (const empty of [null, ""]) {
        assert.deepEqual(problems(GoalModel, "patch", { id, name: empty }), [
          "name: name is required",
        ]);
      }
    });
    
    await t.test("rejects a patch that changes nothing", function () {
      assert.deepEqual(problems(GoalModel, "patch", { id }), [
        ": A patch has to change at least one field",
      ]);
    });
    
    await t.test("checks a patch against the saved record", function () {
      const changes = { id, targetDate: "2026-06-01" };
      assert.deepEqual(problems(GoalModel, "patch", changes), []);
      assert.throws(() => GoalModel.patch(goal, changes), function (error) {
        assert.equal(
          error.errors[0].message,
          "targetDate must be after startDate",
        );
        return true;
      });
    });
    
    await t.test("rejects a change to a different record", function () {
      assert.throws(
        () => GoalModel.patch(goal, { id: 8, name: "Car" }),
        /is for a different record/,
      );
    });
    
    await t.test("rejects a record with too little or too much", function () {
      const { name, ...rest } = goal;
      const record = { ...rest, password: "secret" };
      assert.deepEqual(problems(GoalModel, "output", record), [
        "password: password isn't a field",
        "name: name is required",
      ]);
    });
    
    await t.test("rejects anything that isn't an object", function () {
      for (const input of [undefined, null, "goal", 5, [], [goal]]) {
        assert.equal(GoalModel.schemaFor("create").test(input), false);
      }
    });
    
    await t.test("isn't fooled by names every object has", function () {
      const input = JSON.parse(`{ "__proto__": { "id": 1 }, "toString": 1 }`);
      assert.deepEqual(
        problems(GoalModel, "create", { ...newGoal, toString: 1 }),
        ["toString: toString isn't a field"],
      );
      assert.ok(
        problems(GoalModel, "create", input)
          .includes("__proto__: __proto__ isn't a field"),
      );
      const inherited = Object.create({ name: "Boat" });
      assert.ok(
        problems(GoalModel, "create", inherited)
          .includes("name: name is required"),
      );
    });
    
    await t.test("compares entities by ID, and records by value", function () {
      const later = { ...goal, name: "Car" };
      assert.equal(GoalModel.isSameEntity(goal, later), true);
      assert.equal(GoalModel.isSameRecord(goal, later), false);
      assert.equal(GoalModel.isSameRecord(goal, { ...goal }), true);
      assert.equal(GoalModel.isSameEntity(goal, { ...goal, id: 8 }), false);
      assert.equal(GoalModel.isSameEntity(newGoal, newGoal), false);
      assert.equal(GoalModel.isSameEntity(undefined, undefined), false);
    });
    
    await t.test("rejects an operation that doesn't exist", function () {
      assert.throws(() => GoalModel.schemaFor("creat"), /"creat" isn't one of/);
    });
  });
}

test("every style makes the same model", function () {
  const [ first, ...others ] = Object.values(styles);
  for (const other of others) {
    assert.deepEqual(plain(other.fields), plain(first.fields));
  }
});

test("a mistake in a model fails right away", async function (t) {
  const mistakes = {
    "no identifier": [
      /needs one identifier/,
      () => model(required("name", string())),
    ],
    "two identifiers": [
      /this has 2/,
      () => model(identifier("id"), identifier("other")),
    ],
    "a field that doesn't say what kind it is": [
      /name: say if it's an identifier\(\), required\(\)/,
      () => model({ fields: { id: identifier(), name: string() } }),
    ],
    "a field that's two kinds": [
      /can't be both required\(\) and optional\(\)/,
      () => model(identifier("id"), required("name", optional())),
    ],
    "a default for a required field": [
      /only for an optional\(\) field/,
      () => model(identifier("id"), required("size", defaultsTo(1), number())),
    ],
    "a field the server sets that's immutable": [
      /only for a field that the caller sets/,
      () => model(identifier("id"), outputOnly("size", immutable(), number())),
    ],
    "two types that disagree": [
      /can't be both/,
      () => {
        return model(
          identifier("id"),
          required("name", string.maxLength(5), number.min(1)),
        );
      },
    ],
    "a default that breaks its own checks": [
      hasValidationErrors,
      () => {
        return model(
          identifier("id"),
          optional("size", defaultsTo(0), number.min(1)),
        );
      },
    ],
    "a rule for a field that isn't there": [
      /names endDate, which isn't a field/,
      () => {
        return model(
          identifier("id"),
          required("startDate", string.isoDate()),
          datesInOrder("startDate", "endDate"),
        );
      },
    ],
    "a rule for the wrong type": [
      /compares a number, but startDate is a date/,
      () => {
        return model(
          identifier("id"),
          required("startDate", string.isoDate()),
          increasingOrEqual("startDate", "startDate"),
        );
      },
    ],
    "the same field twice": [
      /name is in the model twice/,
      () => {
        return model(
          identifier("id"),
          required("name", string()),
          optional("name", string()),
        );
      },
    ],
    "an object with an unknown part": [
      /has fields and rules, not feilds/,
      () => model({ feilds: {} }),
    ],
    "an unknown option for a field class": [
      /has no maxLenght option/,
      () => new TextField({ maxLenght: 5 }),
    ],
    "a rule above its fields in a class": [
      /comes after the rule/,
      () => {
        class EventModel extends Model {
          id = new IdentifierField();
          inOrder = new DatesInOrder(this.startDate, this.endDate);
          startDate = new DateField();
          endDate = new DateField();
        }
        return EventModel.fields;
      },
    ],
  };
  
  for (const [ mistake, [ expected, define ] ] of Object.entries(mistakes)) {
    await t.test(mistake, () => assert.throws(define, expected));
  }
});

test("a field takes the strictest of its checks", function () {
  const { fields } = model(
    identifier("id"),
    required("code", string.maxLength(10), string.maxLength(5)),
    required("size", oneOf("S", "M", "L"), oneOf("M", "L", "XL")),
  );
  assert.equal(fields.code.maxLength, 5);
  assert.deepEqual(fields.size.values, ["M", "L"]);
});

test("a check written as a plain function still runs", function () {
  const isEven = new Validator(function requireEven(value) {
    if (value % 2 !== 0) throw new ValidationError("Must be even");
  });
  const SeatModel = model(
    identifier("id"),
    required("seats", type(Number), isEven),
  );
  assert.equal(SeatModel.fields.seats.custom, true);
  assert.deepEqual(problems(SeatModel, "create", { seats: 3 }), [
    "seats: Must be even",
  ]);
});

test("models can share fields", async function (t) {
  const personFields = sharedFields(
    required("name", string.maxLength(100)),
    required("email", string.email()),
  );
  
  await t.test("as they are", function () {
    const { fields } = model(identifier("id"), personFields("name", "email"));
    assert.deepEqual(fields.name.labels, ["required"]);
    assert.equal(fields.name.maxLength, 100);
  });
  
  await t.test("with one thing changed", function () {
    const ContactModel = model(
      identifier("id"),
      personFields(required("name", string.maxLength(50)), optional("email")),
    );
    assert.equal(ContactModel.fields.name.maxLength, 50);
    assert.deepEqual(ContactModel.fields.email.labels, ["optional"]);
    assert.deepEqual(ContactModel.create({ name: "Sam" }), {
      name: "Sam",
      email: null,
    });
    const input = { name: "x".repeat(60), email: "sam" };
    assert.deepEqual(problems(ContactModel, "create", input), [
      "name: String must be no longer than 50 characters",
      "email: Value must be a valid email address",
    ]);
  });
  
  await t.test("without changing the shared ones", function () {
    model(identifier("id"), personFields(optional("name")));
    const { fields } = model(identifier("id"), personFields("name"));
    assert.deepEqual(fields.name.labels, ["required"]);
  });
  
  await t.test("and a misspelled name is an error", function () {
    assert.throws(
      () => personFields("nmae"),
      /nmae isn't a shared field\. These are: name, email/,
    );
  });
});

test("a class can build on another", function () {
  class SharedGoalModel extends ClassModel {
    ownerCount = new NumberField({ minimum: 2, decimalPlaces: 0 });
  }
  assert.ok(SharedGoalModel.fields.ownerCount);
  assert.equal(ClassModel.fields.ownerCount, undefined);
  assert.equal(SharedGoalModel.rules.length, 2);
});

function problems(GoalModel, operation, input) {
  const { errors = [] } = GoalModel.schemaFor(operation).validate(input);
  return errors.map(({ path, message }) => `${path.join(".")}: ${message}`);
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function hasValidationErrors(error) {
  return error.errors.every((inner) => inner instanceof ValidationError);
}
