// Compares the model with the same rules written out by hand, on thousands of
// random inputs. The two have to agree every time.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { GoalModel as FunctionsModel } from "./goal-model.functions.js";
import { GoalModel as ObjectModel } from "./goal-model.object.js";
import { GoalModel as ClassModel } from "./goal-model.class.js";

const models = [FunctionsModel, ObjectModel, ClassModel];
const runs = { numRuns: 20_000 };

const LARGEST_AMOUNT = 99_999_999_999_999.99;
const isEmpty = (value) => [undefined, null, ""].includes(value);
const isID = (value) => Number.isSafeInteger(value) && value > 0;
const isText = (length) => (value) => {
  return typeof value === "string" && value.length <= length;
};
const isMoney = (value) => {
  return typeof value === "number" && value >= 0 && value <= LARGEST_AMOUNT &&
    Number(value.toFixed(2)) === value;
};
const isDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [ year, month, day ] = value.split("-").map(Number);
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1];
};

const checks = {
  id: isID,
  accountID: isID,
  name: isText(191),
  startDate: isDate,
  startAmount: isMoney,
  targetDate: isDate,
  targetAmount: isMoney,
  notes: isText(1000),
  createdOn: isDate,
};
const names = Object.keys(checks);

// The fields each operation takes, and the ones that can't be empty.
const byHand = {
  create: {
    takes: names.filter((name) => !["id", "createdOn"].includes(name)),
    needs: ["accountID", "name", "startDate", "targetDate", "targetAmount"],
  },
  update: {
    takes: names.filter((name) => !["accountID", "createdOn"].includes(name)),
    needs: ["id", "name", "startDate", "targetDate", "targetAmount"],
  },
  patch: {
    takes: names.filter((name) => !["accountID", "createdOn"].includes(name)),
    needs: ["id"],
  },
  output: {
    takes: names,
    needs: names.filter((name) => name !== "notes"),
  },
};

const anyDate = fc.oneof(
  fc.date({
    min: new Date("1999-01-01"),
    max: new Date("2101-01-01"),
    noInvalidDate: true,
  }).map((date) => date.toISOString().slice(0, 10)),
  fc.constantFrom("2028-02-29", "2027-02-29", "2027-04-31", "27-01-01"),
);
const anyMoney = fc.oneof(
  fc.integer({ min: 0, max: 1_000_000 }).map((cents) => cents / 100),
  fc.constantFrom(0, -0, -0.01, 0.001, LARGEST_AMOUNT, 1e14, Infinity, NaN),
);
const junk = fc.oneof(
  fc.constantFrom(undefined, null, "", true, "5", [], {}, " "),
  fc.anything(),
);
const mostly = (arbitrary) => fc.oneof(
  { weight: 12, arbitrary },
  { weight: 1, arbitrary: junk },
);
const anyInput = fc.record({
  id: mostly(fc.constantFrom(1, 2, 0, 1.5, 2 ** 53)),
  accountID: mostly(fc.constantFrom(1, 2, 0)),
  name: mostly(fc.string({ minLength: 1, maxLength: 200 })),
  startDate: mostly(anyDate),
  startAmount: mostly(anyMoney),
  targetDate: mostly(anyDate),
  targetAmount: mostly(anyMoney),
  notes: mostly(fc.string({ maxLength: 20 })),
  createdOn: mostly(anyDate),
  typo: junk,
}, { requiredKeys: [] });

for (const operation of Object.keys(byHand)) {
  test(`${operation} agrees with the rules written by hand`, function () {
    let accepted = 0;
    fc.assert(fc.property(anyInput, fc.boolean(), function (input, isTrimmed) {
      const candidate = isTrimmed ? trim(input, operation) : input;
      const expected = isValidByHand(candidate, operation);
      if (expected) accepted += 1;
      
      for (const GoalModel of models) {
        const result = GoalModel.schemaFor(operation).validate(candidate);
        assert.equal(result.valid, expected);
        if (result.valid) {
          assert.deepEqual(result.value, resultByHand(candidate, operation));
        } else {
          assert.ok(result.errors.length > 0);
        }
      }
    }), runs);
    assert.ok(accepted > 500, `only ${accepted} inputs were valid`);
  });
}

// Drops the fields an operation doesn't take, so that more inputs are valid.
function trim(input, operation) {
  return Object.fromEntries(Object.entries(input).filter(([ name ]) => {
    return byHand[operation].takes.includes(name);
  }));
}

function isValidByHand(input, operation) {
  const { takes, needs } = byHand[operation];
  if (Object.keys(input).some((name) => !takes.includes(name))) return false;
  if (needs.some((name) => isEmpty(input[name]))) return false;
  for (const name of takes) {
    if (!isEmpty(input[name]) && !checks[name](input[name])) return false;
  }
  if (operation === "patch") {
    const given = takes.filter((name) => input[name] !== undefined);
    if (given.length < 2) return false;
    const isCleared = given.some((name) => {
      return name !== "notes" && isEmpty(input[name]);
    });
    if (isCleared) return false;
  }
  const { startDate, targetDate, startAmount, targetAmount } =
    resultByHand(input, operation);
  if (startDate && targetDate && !(startDate < targetDate)) return false;
  const hasAmounts = startAmount !== undefined && targetAmount !== undefined;
  return !hasAmounts || startAmount <= targetAmount;
}

function resultByHand(input, operation) {
  const result = {};
  for (const name of byHand[operation].takes) {
    const value = input[name];
    if (operation === "patch" && value === undefined) continue;
    if (!isEmpty(value)) result[name] = value;
    else result[name] = name === "startAmount" ? 0 : null;
  }
  return result;
}
