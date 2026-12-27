// Compares the model with the same rules written out by hand, on thousands of
// random inputs. The two have to agree every time.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { Goal as FunctionsGoal } from "./goal.functions.js";
import { Goal as ObjectGoal } from "./goal.object.js";
import { Goal as ClassGoal } from "./goal.class.js";
import { Goal as CombinedGoal } from "./goal.combined.js";
import { Goal as ExtendingGoal } from "./goal.extends.js";

const models = [
  FunctionsGoal, ObjectGoal, ClassGoal, CombinedGoal, ExtendingGoal,
];
const runs = { numRuns: 2000 };

const LARGEST_AMOUNT = 9_999_999_999_999.99;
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
    needs: names,
  },
};

const good = {
  id: fc.bigInt({ min: 1n, max: 10n ** 18n - 1n }).map(String),
  accountID: fc.bigInt({ min: 1n, max: 10n ** 18n - 1n }).map(String),
  name: fc.string({ minLength: 1, maxLength: 191 }),
  startDate: dateBetween("1999-01-01", "2030-01-01"),
  startAmount: cents(0, 100_000),
  targetDate: dateBetween("2029-01-01", "2101-01-01"),
  targetAmount: cents(90_000, 10_000_000),
  notes: fc.string({ maxLength: 20 }),
  createdOn: dateBetween("1999-01-01", "2101-01-01"),
};
const bad = fc.oneof(
  fc.constantFrom(
    undefined, null, "", true, "5", "05", "0", "-5", "5.0", "1e3", 5,
    "9".repeat(19), [], {}, " ", 0, -0, -0.01, 0.001, 1.5,
    LARGEST_AMOUNT, 1e14, 2 ** 53, Infinity, NaN, "2028-02-29", "2027-02-29",
    "2027-04-31", "27-01-01", "x".repeat(191), "x".repeat(192),
  ),
  fc.anything(),
);
const mostlyGood = Object.fromEntries(names.map((name) => {
  return [name, fc.oneof(
    { weight: 15, arbitrary: good[name] },
    { weight: 1, arbitrary: bad },
  )];
}));
const anyInput = fc.oneof(
  fc.record(mostlyGood, { noNullPrototype: true }),
  fc.record({ ...mostlyGood, typo: bad }, {
    requiredKeys: [],
    noNullPrototype: true,
  }),
);

for (const operation of Object.keys(byHand)) {
  test(`${operation} agrees with the rules written by hand`, function () {
    let accepted = 0;
    fc.assert(fc.property(anyInput, fc.boolean(), function (input, isTrimmed) {
      const candidate = isTrimmed ? trim(input, operation) : input;
      const expected = isValidByHand(candidate, operation);
      if (expected) accepted += 1;
      
      for (const Goal of models) {
        const result = Goal[`${operation}Schema`].validate(candidate);
        assert.equal(result.valid, expected);
        if (result.valid) {
          assert.deepEqual(result.value, resultByHand(candidate, operation));
        } else {
          assert.ok(result.errors.length > 0);
        }
      }
    }), runs);
    assert.ok(accepted > 200, `only ${accepted} inputs were valid`);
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
  if (needs.some((name) => isEmpty(name, input[name]))) return false;
  for (const name of takes) {
    if (!isEmpty(name, input[name]) && !checks[name](input[name])) return false;
  }
  if (operation === "patch") {
    const given = takes.filter((name) => input[name] !== undefined);
    if (given.length < 2) return false;
    const isCleared = given.some((name) => {
      const isOptional = name === "notes" || name === "startAmount";
      return !isOptional && isEmpty(name, input[name]);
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
    if (!isEmpty(name, value)) result[name] = value;
    else result[name] = name === "startAmount" ? 0 : "";
  }
  return result;
}

function isEmpty(name, value) {
  if (value === "") return name !== "notes";
  return value === undefined || value === null;
}

function isID(value) {
  if (typeof value !== "string" || value === "") return false;
  const characters = Array.from(value);
  const isDigits = characters.every((character) => {
    return "0123456789".includes(character);
  });
  return isDigits && characters[0] !== "0" && characters.length <= 18;
}

function isText(length) {
  return function isShortEnough(value) {
    return typeof value === "string" && value.length <= length;
  };
}

function isMoney(value) {
  return typeof value === "number" && value >= 0 && value <= LARGEST_AMOUNT &&
    Number(value.toFixed(2)) === value;
}

function isDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [ year, month, day ] = value.split("-").map(Number);
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1];
}

function dateBetween(min, max) {
  const dates = fc.date({
    min: new Date(min),
    max: new Date(max),
    noInvalidDate: true,
  });
  return dates.map((date) => date.toISOString().slice(0, 10));
}

function cents(min, max) {
  return fc.integer({ min, max }).map((amount) => amount / 100);
}
