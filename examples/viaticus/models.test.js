import { test } from "node:test";
import assert from "node:assert/strict";
import * as functions from "./models.functions.js";
import * as object from "./models.object.js";
import * as classes from "./models.class.js";

const names = Object.keys(functions);
const samples = {
  AccountModel: { name: "Checking", type: "ASSET", websiteLink: "bank.com" },
  ExpenseModel: { name: "Food", movingAverageDays: 90 },
  GoalModel: {
    name: "Boat",
    startDate: "2027-01-01",
    targetDate: "2027-12-31",
    targetAmount: 5000,
  },
  InvestmentModel: { name: "Retirement" },
  HoldingModel: {
    investmentID: 4, symbol: "VTI", acquisitionPrice: 210.5, quantity: 1.125,
  },
  TransactionModel: {
    description: "Groceries", account: "Checking", amount: -52.1,
    date: "2026-12-26",
  },
  ImportedTransactionModel: {
    description: "Groceries", account: "Checking", amount: -52.1,
    date: "2026-12-26", bankID: "20261226-1",
  },
  ReminderModel: {
    description: "Rent", startDate: "2027-01-01", monthsBetween: 1,
  },
  TaskModel: {},
  UserModel: { username: "sam", password: "long enough" },
};
const badValues = [
  undefined, null, "", "x", "x".repeat(3000), 0, -1, 1.5, 1.2345, 1e15, true,
  [], {}, "2027-02-30", "2027-06-01",
];

test("all three styles have every model", function () {
  assert.equal(names.length, 10);
  assert.deepEqual(Object.keys(object).sort(), names.toSorted());
  assert.deepEqual(Object.keys(classes).sort(), names.toSorted());
});

for (const name of names) {
  test(`${name} is the same in all three styles`, function () {
    const models = [functions[name], object[name], classes[name]];
    const [ first, ...others ] = models;
    for (const other of others) {
      assert.deepEqual(plain(other.fields), plain(first.fields));
      assert.equal(other.rules.length, first.rules.length);
    }
    
    assert.ok(first.create(samples[name]));
    for (const input of variationsOf(samples[name], first)) {
      for (const operation of ["create", "update", "patch", "output"]) {
        const [ expected, ...actual ] = models.map((model) => {
          return outcome(model.schemaFor(operation).validate(input));
        });
        for (const result of actual) assert.deepEqual(result, expected);
      }
    }
  });
}

test("text limits match the columns in the database", function () {
  const columns = {
    AccountModel: { name: 191, institutionID: 32, websiteLink: 2048 },
    ExpenseModel: { name: 191 },
    GoalModel: { name: 191 },
    InvestmentModel: { name: 191 },
    HoldingModel: { symbol: 8 },
    TransactionModel: {
      description: 191, account: 50, category: 50, bankID: 128,
    },
    ImportedTransactionModel: { description: 191, account: 50, bankID: 128 },
    ReminderModel: { description: 191, account: 50, category: 50, link: 50 },
    TaskModel: { name: 191, description: 2048 },
    UserModel: {
      username: 20, password: 128, firstName: 20, lastName: 20, email: 50,
    },
  };
  for (const [ name, expected ] of Object.entries(columns)) {
    const limits = Object.values(functions[name].fields)
      .filter((field) => field.type === "string" && !field.values)
      .map((field) => [field.name, field.maxLength]);
    assert.deepEqual(Object.fromEntries(limits), expected);
  }
});

test("a password can be saved, and never comes back", function () {
  const { UserModel } = functions;
  const user = {
    id: 1, username: "sam", firstName: null, lastName: null, email: null,
  };
  assert.equal(UserModel.create(samples.UserModel).password, "long enough");
  assert.equal(UserModel.schemaFor("output").test(user), true);
  assert.equal(
    UserModel.schemaFor("output").test({ ...user, password: "long enough" }),
    false,
  );
  assert.deepEqual(
    UserModel.patch(user, { id: 1, password: "even longer" }),
    { ...user, password: "even longer" },
  );
});

test("what differs between a transaction and a reminder", function () {
  const { TransactionModel, ReminderModel } = functions;
  for (const name of ["account", "amount"]) {
    assert.deepEqual(TransactionModel.fields[name].labels, ["required"]);
    assert.deepEqual(ReminderModel.fields[name].labels, ["optional"]);
  }
});

// The sample with each field changed to each bad value, one at a time.
function variationsOf(sample, model) {
  const full = { ...sample, id: 1 };
  return Object.keys(model.fields).flatMap((name) => {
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

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}
