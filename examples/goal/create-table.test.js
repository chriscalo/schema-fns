// Puts the same random goals through the model and through a real Postgres
// table made from it. The two have to agree on which ones are valid.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { PGlite } from "@electric-sql/pglite";
import { GoalModel } from "./goal-model.class.js";
import { createTable, mysql, postgres } from "./create-table.js";

let database;

before(async function () {
  database = new PGlite();
  await database.exec(createTable("Goal", GoalModel, postgres));
});

after(async function () {
  await database.close();
});

const largestAmount = 99_999_999_999_999.99;
const day = fc.constantFrom(
  "1999-12-31", "2027-01-01", "2027-01-02", "2028-02-29", "9999-12-31",
);
const amount = fc.constantFrom(
  -0.01, 0, 0.01, 19.99, 5000, 1e13, largestAmount,
);
const validGoal = fc.record({
  accountID: fc.constantFrom(1, Number.MAX_SAFE_INTEGER),
  name: fc.constantFrom("Boat", " ", "x".repeat(191), "🚤"),
  startDate: fc.constantFrom("1999-12-31", "2027-01-01"),
  startAmount: fc.constantFrom(0, 0.01, 19.99),
  targetDate: fc.constantFrom("2027-01-02", "2028-02-29", "9999-12-31"),
  targetAmount: fc.constantFrom(19.99, 5000, largestAmount),
  notes: fc.constantFrom(null, "Used", "x".repeat(1000)),
  createdOn: day,
}, { noNullPrototype: true });
const anyGoal = fc.record({
  accountID: fc.constantFrom(-1, 0, 1, Number.MAX_SAFE_INTEGER),
  name: fc.oneof(
    fc.constantFrom("Boat", "", " ", "x".repeat(191), "x".repeat(192), "🚤"),
    fc.string(),
  ),
  startDate: day,
  startAmount: amount,
  targetDate: day,
  targetAmount: amount,
  notes: fc.constantFrom(null, "Used", "x".repeat(1000), "x".repeat(1001)),
  createdOn: day,
}, { noNullPrototype: true });

test("the model and the table agree", async function () {
  const counts = { valid: 0, invalid: 0 };
  const goals = fc.oneof(anyGoal, validGoal);
  await fc.assert(fc.asyncProperty(goals, async function (goal) {
    const isValid = GoalModel.schemaFor("output").test({ ...goal, id: 1 });
    counts[isValid ? "valid" : "invalid"] += 1;
    
    const saved = await insert(goal);
    assert.equal(Boolean(saved), isValid);
    if (saved) assert.deepEqual(saved, goal);
  }), { numRuns: 1000 });
  assert.ok(counts.valid > 50 && counts.invalid > 50, JSON.stringify(counts));
});

test("the table fills in the default", async function () {
  const { rows } = await database.query(`
    insert into "Goal"
      ("accountID", "name", "startDate", "targetDate", "targetAmount",
        "createdOn")
    values (1, 'Boat', '2027-01-01', '2027-12-31', 5000, '2026-12-26')
    returning "startAmount"::float as "startAmount"
  `);
  assert.deepEqual(rows, [{ startAmount: 0 }]);
});

test("MySQL gets the same rules", function () {
  const sql = createTable("Goal", GoalModel, mysql);
  assert.match(sql, /`id` bigint not null auto_increment primary key/);
  assert.match(sql, /check \(`startDate` < `targetDate`\)/);
});

async function insert(goal) {
  const names = Object.keys(goal);
  const columns = names.map((name) => `"${name}"`).join(", ");
  const places = names.map((name, index) => `$${index + 1}`).join(", ");
  try {
    const { rows } = await database.query(`
      insert into "Goal" (${columns}) values (${places})
      returning "accountID"::float as "accountID", "name", "notes",
        "startDate"::text, "targetDate"::text, "createdOn"::text,
        "startAmount"::float, "targetAmount"::float
    `, Object.values(goal));
    return rows[0];
  } catch (error) {
    const isBrokenRule = /violates|too long/.test(error.message);
    if (!isBrokenRule) throw error;
    return undefined;
  }
}
