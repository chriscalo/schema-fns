import { test } from "node:test";
import assert from "node:assert/strict";
import * as functions from "./models.functions.js";
import * as object from "./models.object.js";
import * as classes from "./models.class.js";
import * as combined from "./models.combined.js";
import * as extending from "./models.extends.js";

const names = Object.keys(functions);
const samples = {
  Account: { name: "Checking", type: "ASSET", websiteLink: "bank.com" },
  Expense: { name: "Food", movingAverageDays: 90 },
  Goal: {
    name: "Boat",
    startDate: "2027-01-01",
    targetDate: "2027-12-31",
    targetAmount: 5000,
  },
  Investment: { name: "Retirement" },
  Holding: {
    investmentID: "4", symbol: "VTI", acquisitionPrice: 210.5, quantity: 1.125,
  },
  Transaction: {
    description: "Groceries", account: "Checking", amount: -52.1,
    date: "2026-12-26",
  },
  ImportedTransaction: {
    description: "Groceries", account: "Checking", amount: -52.1,
    date: "2026-12-26", bankID: "20261226-1",
  },
  Reminder: {
    description: "Rent", startDate: "2027-01-01", monthsBetween: 1,
  },
  Task: {},
  User: { username: "sam", password: "long enough" },
};
const badValues = [
  undefined, null, "", "x", "x".repeat(3000), 0, -1, 1.5, 1.2345, 1e15, true,
  [], {}, "2027-02-30", "2027-06-01",
];

test("every style have every model", function () {
  assert.equal(names.length, 10);
  assert.deepEqual(Object.keys(object).sort(), names.toSorted());
  assert.deepEqual(Object.keys(classes).sort(), names.toSorted());
  assert.deepEqual(Object.keys(combined).sort(), names.toSorted());
  assert.deepEqual(Object.keys(extending).sort(), names.toSorted());
});

for (const name of names) {
  test(`${name} is the same in every style`, function () {
    const models = [functions, object, classes, combined, extending]
      .map((models) => models[name]);
    const [ first, ...others ] = models;
    for (const other of others) {
      assert.deepEqual(other.describe(), first.describe());
    }
    
    assert.ok(first.createSchema.test(samples[name]));
    for (const input of variationsOf(samples[name], first)) {
      for (const operation of ["create", "update", "patch", "output"]) {
        const [ expected, ...actual ] = models.map((model) => {
          return outcome(model[`${operation}Schema`].validate(input));
        });
        for (const result of actual) assert.deepEqual(result, expected);
      }
    }
  });
}

test("text limits match the columns in the database", function () {
  const columns = {
    Account: { name: 191, institutionID: 32, websiteLink: 2048 },
    Expense: { name: 191 },
    Goal: { name: 191 },
    Investment: { name: 191 },
    Holding: { symbol: 8 },
    Transaction: {
      description: 191, account: 50, category: 50, bankID: 128,
    },
    ImportedTransaction: { description: 191, account: 50, bankID: 128 },
    Reminder: { description: 191, account: 50, category: 50, link: 50 },
    Task: { name: 191, description: 2048 },
    User: {
      username: 20, password: 128, firstName: 20, lastName: 20, email: 50,
    },
  };
  for (const [ name, expected ] of Object.entries(columns)) {
    const limits = Object.entries(functions[name].describe().fields)
      .filter(([ , field ]) => field.type === "text")
      .filter(([ , field ]) => !field.values && !field.digits)
      .map(([ fieldName, field ]) => [fieldName, field.maxLength]);
    assert.deepEqual(Object.fromEntries(limits), expected);
  }
});

test("a password can be saved, and never comes back", function () {
  const { User } = combined;
  const user = {
    id: "1", username: "sam", firstName: "", lastName: "", email: "",
  };
  const input = User.createSchema.assert(samples.User).value;
  assert.equal(input.password, "long enough");
  assert.equal(User.outputSchema.test(user), true);
  assert.equal(
    User.outputSchema.test({ ...user, password: "long enough" }),
    false,
  );
  
  const changed = User.from(user).patch({ password: "even longer" });
  assert.equal(changed.password, "even longer");
  assert.deepEqual(JSON.parse(JSON.stringify(changed)), user);
});

test("what differs between a transaction and a reminder", function () {
  const { Transaction, Reminder } = functions;
  const { account, amount } = Transaction.describe().fields;
  const { fields } = Reminder.describe();
  assert.deepEqual(fields.account, { ...account, default: "" });
  assert.deepEqual(fields.amount, { ...amount, optional: true });
});

// The sample with each field changed to each bad value, one at a time.
function variationsOf(sample, model) {
  const full = { ...sample, id: "1" };
  return Object.keys(model.describe().fields).flatMap((name) => {
    return badValues.map((value) => ({ ...full, [name]: value }));
  }).flatMap((input) => {
    const { id, ...withoutID } = input;
    return [input, withoutID];
  });
}

function outcome({ valid, value, errors = [] }) {
  const paths = new Set(errors.map((error) => error.path.join(".")));
  return { valid, value, paths: Array.from(paths).sort() };
}
