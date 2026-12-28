import { test } from "node:test";
import assert from "node:assert/strict";
import { inspect } from "node:util";
import { Validator, ValidationError } from "#/schema.js";
import {
  Model, model, field, rule, kind, identifier, digits, uuid, text, wholeNumber,
  decimal, date, choice, optional, immutable, outputOnly, defaultsTo, minLength,
  maxLength, min, dateOrderRule, comparisonRule,
} from "#/model.js";
import { Goal as FunctionsGoal } from "#/examples/goal/goal.functions.js";
import { Goal as ObjectGoal } from "#/examples/goal/goal.object.js";
import { Goal as ClassGoal } from "#/examples/goal/goal.js";

const styles = {
  "functions": FunctionsGoal,
  "an object": ObjectGoal,
  "a class": ClassGoal,
};

const newGoal = {
  accountID: "3",
  name: "Boat",
  startDate: "2027-01-01",
  targetDate: "2027-12-31",
  targetAmount: 5000,
};

const goal = {
  ...newGoal,
  id: "7",
  startAmount: 0,
  notes: "Used, under 20 feet",
  createdOn: "2026-12-26",
};

const { id, createdOn, accountID, ...editable } = goal;

for (const [ style, Goal ] of Object.entries(styles)) {
  test(`a model written as ${style}`, async function (t) {
    await t.test("creates, filling in what was left out", function () {
      assert.deepEqual(Goal.createSchema.assert(newGoal).value, {
        ...newGoal,
        startAmount: 0,
        notes: "",
      });
    });
    
    await t.test("rejects what a caller can't send in a create", function () {
      const input = { ...newGoal, id: "7", createdOn: "2026-12-26", nmae: "x" };
      assert.deepEqual(problems(Goal, "create", input), [
        "id: id is set by the server",
        "createdOn: createdOn is set by the server",
        "nmae: nmae isn't a field",
      ]);
    });
    
    await t.test("reports every problem at once, by field", function () {
      const input = { name: "", startDate: "2027-02-30", targetAmount: "50" };
      const paths = Goal.createSchema.validate(input).errors
        .map((error) => error.path.join());
      assert.deepEqual(Array.from(new Set(paths)), [
        "accountID", "name", "startDate", "targetDate", "targetAmount",
      ]);
    });
    
    await t.test("replaces every editable field in an update", function () {
      const { notes, startAmount, ...input } = editable;
      const updated = new Goal(goal).update({ ...input, name: "Car" });
      assert.deepEqual(plain(updated), {
        ...goal,
        name: "Car",
        notes: "",
        startAmount: 0,
      });
    });
    
    await t.test("rejects an update with a field missing", function () {
      const { name, ...input } = editable;
      assert.deepEqual(problems(Goal, "update", input), [
        "id: id is required",
        "name: name is required",
      ]);
    });
    
    await t.test("rejects a change to what can't change", function () {
      const changes = { id, accountID: "4", createdOn: "2027-01-01" };
      for (const operation of ["update", "patch"]) {
        const input = { ...editable, ...changes };
        assert.deepEqual(problems(Goal, operation, input), [
          "accountID: accountID can't be changed",
          "createdOn: createdOn is set by the server",
        ]);
      }
    });
    
    await t.test("changes only the given fields in a patch", function () {
      const before = structuredClone(goal);
      assert.deepEqual(plain(new Goal(goal).patch({ targetAmount: 6000 })), {
        ...goal,
        targetAmount: 6000,
      });
      assert.deepEqual(goal, before);
    });
    
    await t.test("saves the same empty text however it's sent", function () {
      const { notes, ...rest } = goal;
      const { notes: sameNotes, ...input } = editable;
      const saved = new Goal(goal);
      for (const empty of [{}, ...[undefined, null, ""].map((value) => {
        return { notes: value };
      })]) {
        const created = Goal.createSchema.assert({ ...newGoal, ...empty });
        assert.equal(created.value.notes, "");
        assert.equal(new Goal({ ...rest, ...empty }).notes, "");
        assert.equal(saved.update({ ...input, ...empty }).notes, "");
      }
      assert.equal(saved.patch({ notes: null }).notes, "");
      assert.equal(saved.patch({ notes: "" }).notes, "");
    });
    
    await t.test("goes back to the default when it's cleared", function () {
      const saved = { ...goal, startAmount: 100 };
      const patched = new Goal(saved).patch({ id, startAmount: null });
      assert.equal(patched.startAmount, 0);
    });
    
    await t.test("rejects a patch that clears a required field", function () {
      for (const empty of [null, ""]) {
        assert.deepEqual(problems(Goal, "patch", { id, name: empty }), [
          "name: name is required",
        ]);
      }
    });
    
    await t.test("rejects a patch that changes nothing", function () {
      assert.deepEqual(problems(Goal, "patch", { id }), [
        ": A patch has to change at least one field",
      ]);
    });
    
    await t.test("checks a patch against the saved record", function () {
      const changes = { id, targetDate: "2026-06-01" };
      assert.deepEqual(problems(Goal, "patch", changes), []);
      assert.throws(() => new Goal(goal).patch(changes), function (error) {
        const [ { message } ] = error.errors;
        assert.equal(message, "targetDate must be after startDate");
        return true;
      });
    });
    
    await t.test("rejects a change to a different record", function () {
      assert.throws(
        () => new Goal(goal).patch({ id: "8", name: "Car" }),
        /is for a different record/,
      );
    });
    
    await t.test("rejects a record with too little or too much", function () {
      const { name, ...rest } = goal;
      const record = { ...rest, password: "secret" };
      assert.deepEqual(problems(Goal, "output", record), [
        "password: password isn't a field",
        "name: name is required",
      ]);
    });
    
    await t.test("rejects anything that isn't an object", function () {
      for (const input of [undefined, null, "goal", 5, [], [goal]]) {
        assert.equal(Goal.createSchema.test(input), false);
      }
    });
    
    await t.test("isn't fooled by names every object has", function () {
      const input = JSON.parse(`{ "__proto__": { "id": 1 }, "toString": 1 }`);
      assert.deepEqual(
        problems(Goal, "create", { ...newGoal, toString: 1 }),
        ["toString: toString isn't a field"],
      );
      assert.ok(
        problems(Goal, "create", input)
          .includes("__proto__: __proto__ isn't a field"),
      );
      const inherited = Object.create({ name: "Boat" });
      assert.ok(
        problems(Goal, "create", inherited)
          .includes("name: name is required"),
      );
    });
    
    await t.test("compares entities by ID, and records by value", function () {
      const saved = new Goal(goal);
      const later = saved.patch({ name: "Car" });
      assert.equal(saved.isSameEntity(later), true);
      assert.equal(saved.isSameRecord(later), false);
      assert.equal(saved.isSameRecord(new Goal(goal)), true);
      assert.equal(saved.isSameEntity({ ...goal, id: "8" }), false);
      assert.equal(saved.isSameEntity(undefined), false);
    });
    
    await t.test("makes a record with new", function () {
      const saved = new Goal(goal);
      assert.ok(saved instanceof Goal && saved instanceof Model);
      assert.deepEqual(plain(saved), goal);
      const misspelled = { ...goal, nmae: "x" };
      assert.throws(() => new Goal(misspelled), hasValidationErrors);
    });
    
    await t.test("can be unfinished or wrong, and says so", function () {
      const started = new Goal();
      assert.equal(started.name, "");
      assert.equal(started.startAmount, 0);
      assert.equal(started.targetAmount, null);
      assert.deepEqual(Object.keys(started.errors).sort(), [
        "accountID", "name", "startDate", "targetAmount", "targetDate",
      ]);
      
      assert.deepEqual(new Goal(newGoal).errors, {});
      const saved = new Goal(goal);
      assert.deepEqual(saved.errors, {});
      saved.name = "";
      assert.deepEqual(Object.keys(saved.errors), ["name"]);
      saved.name = "Car";
      saved.targetDate = "2026-01-01";
      assert.deepEqual(saved.errors, {
        targetDate: "targetDate must be after startDate",
      });
    });
    
    await t.test("checks a changed record when it's handed off", function () {
      const saved = new Goal(goal);
      saved.name = "Car";
      assert.equal(Goal.outputSchema.assert(saved).value.name, "Car");
      assert.equal(Goal.outputSchema.test({ ...saved }), true);
      assert.equal(saved.patch({ targetAmount: 6000 }).name, "Car");
      
      saved.targetDate = "2026-01-01";
      assert.equal(Goal.outputSchema.test(saved), false);
      const misspelled = new Goal(goal);
      misspelled.nmae = "Car";
      assert.deepEqual(problems(Goal, "output", misspelled), [
        "nmae: nmae isn't a field",
      ]);
    });
    
    await t.test("a record from a database has to be whole", function () {
      const { recordSchema } = Goal;
      assert.equal(recordSchema.test(goal), true);
      assert.equal(recordSchema.test({ ...goal, name: "" }), false);
      assert.equal(recordSchema.test(newGoal), false);
    });
  });
}

test("every style makes the same model", function () {
  const [ first, ...others ] = Object.values(styles);
  for (const other of others) {
    assert.deepEqual(other.describe(), first.describe());
  }
});

test("a mistake in a model is an error the first time it's used", async (t) => {
  const mistakes = {
    "no identifier": [
      /needs one identifier/,
      { fields: { name: text() } },
    ],
    "two identifiers": [
      /this has 2/,
      { fields: { id: identifier(digits()), other: identifier(digits()) } },
    ],
    "a field without a kind": [
      /size: a field needs a kind/,
      { fields: { id: identifier(digits()), size: optional() } },
    ],
    "something that isn't a field": [
      /size: this has to be a kind of field, such as text\(\), or a rule/,
      { fields: { id: identifier(digits()), size: text } },
    ],
    "a name that every model has": [
      /patch: every model already has that name/,
      { fields: { id: identifier(digits()), patch: text() } },
    ],
    "a field the server sets that's immutable": [
      /only for a field that the caller sets/,
      {
        fields: {
          id: identifier(digits()),
          size: text(immutable(), outputOnly()),
        },
      },
    ],
    "two types that disagree": [
      /can't be both/,
      { fields: { id: identifier(digits()), size: text(min(1)) } },
    ],
    "a default that breaks its own checks": [
      hasValidationErrors,
      {
        fields: {
          id: identifier(digits()),
          size: decimal(min(1), defaultsTo(0)),
        },
      },
    ],
    "a rule for a field that isn't there": [
      /inOrder: endDate isn't a field/,
      {
        fields: { id: identifier(digits()), startDate: date() },
        rules: { inOrder: dateOrderRule("startDate", "endDate") },
      },
    ],
    "a rule for the wrong type": [
      /compares a number, but startDate is a date/,
      {
        fields: { id: identifier(digits()), startDate: date() },
        rules: { inOrder: comparisonRule("startDate", "<", "startDate") },
      },
    ],
    "a field and a rule with the same name": [
      /low is in the model twice/,
      {
        fields: { id: identifier(digits()), low: decimal(), high: decimal() },
        rules: { low: comparisonRule("low", "<", "high") },
      },
    ],
  };
  for (const [ mistake, [ expected, parts ] ] of Object.entries(mistakes)) {
    await t.test(mistake, function () {
      assert.throws(() => model(parts).createSchema.test({}), expected);
    });
  }
  
  await t.test("the same field twice", function () {
    assert.throws(
      () => model(field("name", text()), field("name", text())),
      /name is in the model twice/,
    );
  });
  
  await t.test("an object with an unknown part", function () {
    assert.throws(
      () => model({ feilds: {} }),
      /has fields and rules, not feilds/,
    );
  });
  
  await t.test("a comparison that doesn't exist", function () {
    assert.throws(() => comparisonRule("low", "=>", "high"), /not =>/);
  });
});

test("a list of parts makes the same model as an object", function () {
  const parts = model(
    field("id", identifier(digits())),
    field("low", decimal()),
    field("high", decimal()),
    rule("inOrder", comparisonRule("low", "<=", "high")),
  );
  const object = model({
    fields: { id: identifier(digits()), low: decimal(), high: decimal() },
    rules: { inOrder: comparisonRule("low", "<=", "high") },
  });
  assert.deepEqual(parts.describe(), object.describe());
});

test("a field takes the strictest of its checks", function () {
  const { fields } = model({
    fields: {
      id: identifier(digits()),
      code: text(maxLength(10), maxLength(5)),
      size: kind(choice(["S", "M", "L"]))(choice(["M", "L", "XL"])),
    },
  }).describe();
  assert.equal(fields.code.maxLength, 5);
  assert.deepEqual(fields.size.values, ["M", "L"]);
});

test("an app can make its own kinds of field", function () {
  const title = kind(text(), maxLength(100));
  const { fields } = model({
    fields: {
      id: identifier(digits()),
      name: title(),
      subtitle: title(minLength(3), optional()),
    },
  }).describe();
  assert.deepEqual(fields.name, { type: "text", maxLength: 100 });
  assert.deepEqual(fields.subtitle, {
    type: "text", maxLength: 100, minLength: 3, optional: true,
  });
});

test("a check written as a plain function still runs", function () {
  const isEven = new Validator(function requireEven(value) {
    if (value % 2 !== 0) throw new ValidationError("Must be even");
  });
  const Table = model({
    fields: { id: identifier(digits()), seats: wholeNumber(isEven) },
  });
  assert.deepEqual(problems(Table, "create", { seats: 3 }), [
    "seats: Must be even",
  ]);
});

test("a model says what its IDs look like", function () {
  const id = "0198de82-b5d7-72d7-94b0-9cc6915d0ede";
  const samples = {
    counted: [identifier(digits()), ["1", "9".repeat(18)], [
      1, 0, "0", "042", "-1", "1.5", "9".repeat(19), id, "", null,
    ]],
    random: [identifier(uuid()), [id], [
      id.toUpperCase(), id.slice(1), `${id}0`, "42", 42, "", null,
    ]],
    any: [identifier(), ["42", id, "clay-march"], [42, "", null]],
  };
  for (const [ kindOfID, good, bad ] of Object.values(samples)) {
    const Book = model({ fields: { id: kindOfID } });
    for (const value of good) assert.equal(new Book({ id: value }).id, value);
    for (const value of bad) assert.ok(!Book.recordSchema.test({ id: value }));
  }
});

test("empty text is missing only where it isn't allowed", function () {
  const Book = model({
    fields: {
      id: identifier(digits()),
      name: text(minLength(1)),
      summary: text(),
      finishedOn: date(optional()),
    },
  });
  const book = { name: "Boats", summary: "", finishedOn: "" };
  assert.deepEqual(Book.createSchema.assert(book).value, {
    name: "Boats", summary: "", finishedOn: null,
  });
  assert.deepEqual(problems(Book, "create", { name: "", summary: null }), [
    "name: name is required",
    "summary: summary is required",
  ]);
});

test("a field can be called name or description", function () {
  class Book extends Model {
    id = identifier(digits());
    name = text();
    description = text(optional());
  }
  const book = new Book({ id: "1", name: "Boats", description: null });
  assert.equal(book.name, "Boats");
  assert.deepEqual(Book.fieldsFor("create"), ["name", "description"]);
  assert.deepEqual(Object.keys(Book.describe().fields), [
    "id", "name", "description",
  ]);
});

test("a model works like any other class", function () {
  class Book extends Model {
    id = identifier(digits());
    name = text();
    finishedOn = date(optional());
    isOpen = false;
    #words = new Map();
    
    countWords() {
      const { name } = this;
      if (!this.#words.has(name)) {
        this.#words.set(name, name.split(" ").length);
      }
      return this.#words.get(name);
    }
  }
  
  const book = new Book({ id: "1", name: "Two boats" });
  assert.equal(book.countWords(), 2);
  assert.equal(book.isOpen, false);
  assert.equal(book.finishedOn, null);
  assert.deepEqual(plain(book), {
    id: "1", name: "Two boats", finishedOn: null,
  });
  assert.equal(Book.outputSchema.test(book), true);
  const changed = book.patch({ name: "One more boat" });
  assert.ok(changed instanceof Book);
  assert.equal(changed.countWords(), 3);
  assert.equal(Book.name, "Book");
  assert.match(inspect(book), /^Book \{ id: '1', name: 'Two boats'/);
});

test("making one record while making another", function () {
  class Author extends Model {
    id = identifier(digits());
    name = text();
  }
  class Book extends Model {
    id = identifier(digits());
    author = new Author({ id: "9", name: "Ann" });
    name = text(minLength(1), maxLength(20));
  }
  const books = [1, 2, 3].map((number) => {
    return new Book({ id: String(number), name: `Book ${number}` });
  });
  assert.deepEqual(books.map(({ name }) => name), [
    "Book 1", "Book 2", "Book 3",
  ]);
  assert.equal(books[2].author.name, "Ann");
});

test("an error partway through doesn't affect the next", async function () {
  let isBroken = false;
  class Book extends Model {
    id = identifier(digits());
    page = isBroken ? fail() : 1;
    name = text();
  }
  function fail() {
    throw new RangeError("No page");
  }
  const record = { id: "1", name: "Boats" };
  assert.equal(new Book(record).name, "Boats");
  isBroken = true;
  assert.throws(() => new Book(record), RangeError);
  isBroken = false;
  assert.equal(new Book(record).name, "Boats");
  await null;
  assert.ok(text() instanceof Validator);
  assert.equal(new Book(record).name, "Boats");
});

test("a class that extends another model has its fields too", function () {
  class SharedGoal extends ClassGoal {
    ownerCount = wholeNumber(min(2));
  }
  const shared = new SharedGoal({ ...goal, ownerCount: 2 });
  assert.equal(shared.amountToSave, 5000);
  assert.equal(shared.ownerCount, 2);
  assert.equal(new ClassGoal(goal).ownerCount, undefined);
});

test("a class can have its own methods, which a change keeps", function () {
  const saved = new ClassGoal(goal);
  assert.equal(saved.amountToSave, 5000);
  assert.equal(saved.patch({ targetAmount: 6000 }).amountToSave, 6000);
});

function problems(Goal, operation, input) {
  const { errors = [] } = Goal[`${operation}Schema`].validate(input);
  return errors.map(({ path, message }) => `${path.join(".")}: ${message}`);
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function hasValidationErrors(error) {
  return error.errors.every((inner) => inner instanceof ValidationError);
}
