// Puts the same random goals through the model and through real tables made
// from it. The two have to agree on which ones are valid.

import { suite, test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { Goal } from "#/examples/goal/goal.js";
import * as models from "#/examples/viaticus/models.js";
import { createTables, fromDatabase } from "#/tables.js";
import { databases, insert } from "./test-databases.js";

const largestAmount = 9_999_999_999_999.99;
const day = fc.constantFrom(
  "1999-12-31", "2027-01-01", "2027-01-02", "2028-02-29", "9999-12-31",
);
const amount = fc.constantFrom(-0.01, 0, 0.01, 19.99, 5000, 9e12);
const validGoal = {
  accountID: fc.constantFrom("1", "9007199254740993", "9".repeat(18)),
  name: fc.constantFrom("Boat", " ", "x".repeat(191), "🚤", "it's a \\"),
  startDate: fc.constantFrom("1999-12-31", "2027-01-01"),
  startAmount: fc.constantFrom(0, 0.01, 19.99),
  targetDate: fc.constantFrom("2027-01-02", "2028-02-29", "9999-12-31"),
  targetAmount: fc.constantFrom(19.99, 5000, largestAmount),
  notes: fc.constantFrom("", "Used", "x".repeat(1000)),
  createdOn: day,
};
const anyGoal = {
  accountID: fc.constantFrom(null, "-1", "0", "1", "x"),
  name: fc.constantFrom(null, "Boat", "", " ", "x".repeat(192), "🚤"),
  startDate: fc.oneof(day, fc.constantFrom(null, "2027-02-29")),
  startAmount: amount,
  targetDate: day,
  targetAmount: amount,
  notes: fc.constantFrom(null, "Used", "x".repeat(1000), "x".repeat(1001)),
  createdOn: day,
};
const goals = fc.oneof(
  fc.record(anyGoal, { noNullPrototype: true }),
  fc.record(validGoal, { noNullPrototype: true }),
);

test("an ID that was already rounded is an error", function () {
  assert.deepEqual(fromDatabase(Goal, { accountID: 5 }), { accountID: "5" });
  assert.throws(
    () => fromDatabase(Goal, { accountID: 9007199254740992 }),
    /accountID is too big to be exact/,
  );
});

for (const { engine, open } of databases) {
  suite(engine.name, function () {
    test("the model and the table agree", async function () {
      const database = await open();
      await database.run(createTables({ Goal }, engine));
      const counts = { valid: 0, invalid: 0 };
      
      await fc.assert(fc.asyncProperty(goals, async function (goal) {
        const isValid = Goal.outputSchema.test({ ...goal, id: "1" });
        counts[isValid ? "valid" : "invalid"] += 1;
        const saved = insert(database, engine, "Goal", goal);
        if (!isValid) {
          await assert.rejects(saved);
          return;
        }
        await saved;
        const rows = await database.query(
          `select * from ${engine.quote("Goal")} order by id desc limit 1;`,
        );
        const record = new Goal(fromDatabase(Goal, rows[0]));
        const { id, ...found } = JSON.parse(JSON.stringify(record));
        assert.deepEqual(found, goal);
      }), { numRuns: 1000 });
      
      const isFair = counts.valid > 50 && counts.invalid > 50;
      assert.ok(isFair, JSON.stringify(counts));
      await database.close();
    });
    
    test("makes a table for every Viaticus model", async function () {
      const database = await open();
      await database.run(createTables(models, engine));
      await database.close();
    });
  });
}
