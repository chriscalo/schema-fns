import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { PGlite } from "@electric-sql/pglite";
import * as fc from "fast-check";
import {
  Model, identifier, reference, digits, uuid, text, date, boolean, inputOnly,
  outputOnly, optional, wholeNumber, decimal, decimalPlaces, max, min,
} from "#/model.js";
import { createTables, postgres, sqlite } from "#/tables.js";
import { money, quantity } from "#/examples/viaticus/kinds.js";
import { insert } from "#/examples/database/test-databases.js";
import {
  hashOf, hashText, hashColumn, postgresFunctions, canonicalJSON,
} from "./computed-hash.js";

class Goal extends Model {
  id = identifier(digits());
  token = reference(uuid(), optional());
  name = text();
  dueOn = date(optional());
  amount = money();
  shares = quantity(optional());
  days = wholeNumber();
  isOpen = boolean();
  password = text(inputOnly());
  balance = money(outputOnly(), optional());
}

const engines = [
  { engine: postgres, open: openPostgres },
  { engine: sqlite, open: openSQLite },
];

for (const { engine, open } of engines) {
  test(`${engine.name} and JavaScript make the same hash`, async function () {
    const { run, query } = await open();
    await run(createGoalTable(engine));
    let count = 0;
    
    await fc.assert(fc.asyncProperty(anyGoal(), async function (goal) {
      if (!Goal.createSchema.test(goal)) return;
      const { value: saved } = Goal.createSchema.validate(goal);
      await insert({ run }, engine, "Goal", saved);
      const [ { hash } ] =
        await query('select hash from "Goal" order by id desc limit 1;');
      count += 1;
      assert.equal(hash, hashOf(Goal, saved));
    }), { numRuns: 1000 });
    assert.ok(count > 500, `only ${count} goals were valid`);
  });
  
  test(`${engine.name} compares and saves in one step`, async function () {
    const { run, query } = await open();
    await run(createGoalTable(engine));
    const boat = {
      token: null, name: "Boat", dueOn: null, amount: 5000, shares: null,
      days: 1, isOpen: true, password: "secret",
    };
    await insert({ run }, engine, "Goal", boat);
    const started = hashOf(Goal, boat);
    
    const update = (change) => query(
      `update "Goal" set ${change} where id = 1 and hash = '${started}'` +
      " returning hash;",
    );
    
    // Nobody can set the balance, so a change to it doesn't get in the way.
    const [ job ] = await update("balance = 90");
    assert.equal(job.hash, started);
    const [ phone ] = await update("amount = 8000");
    assert.equal(phone.hash, hashOf(Goal, { ...boat, amount: 8000 }));
    assert.deepEqual(await update("name = 'Car'"), []);
  });
}

test("the text that's hashed is JSON that anyone can read", function () {
  const goal = {
    token: null, name: 'Big "boat"\n', dueOn: null, amount: 5000.1,
    shares: null, days: 3, isOpen: true,
  };
  const written = '{"amount":5000.1,"days":3,"dueOn":null,"isOpen":true,' +
    '"name":"Big \\"boat\\"\\n","shares":null,"token":null}';
  assert.equal(canonicalJSON(Goal, goal), written);
  assert.deepEqual(JSON.parse(written), goal);
  
  // From the sha256sum command
  assert.equal(
    hashText("Boat"),
    "90406b7d6704fb3b15299101d1e291508bbebd641939316effdb60974f57add9",
  );
});

test("a number that databases write differently is refused", function () {
  const refused = [
    [],
    [decimalPlaces(7), min(0), max(1)],
    [decimalPlaces(2)],
    [decimalPlaces(3), min(0), max(9_999_999_999_999.999)],
    [decimalPlaces(3), min(-9_999_999_999_999.999), max(0)],
  ];
  for (const checks of refused) {
    class Sample extends Model {
      id = identifier(digits());
      size = decimal(...checks);
    }
    assert.throws(() => hashOf(Sample, { size: 1 }), TypeError);
  }
});

function createGoalTable(engine) {
  const firstLine = 'create table "Goal" (\n';
  const sql = createTables({ Goal }, engine);
  assert.ok(sql.startsWith(firstLine));
  return `${firstLine}  ${hashColumn(Goal, engine)},\n` +
    sql.slice(firstLine.length);
}

function anyGoal() {
  return fc.record({
    token: fc.option(fc.uuid()),
    name: fc.oneof(
      fc.string({ minLength: 1, unit: "binary" }),
      fc.constantFrom("😀", "é", "e\u0301", "a\nb", "\\", "'", "1:1;"),
    ),
    dueOn: fc.option(fc.date({
      min: new Date("0001-01-01"),
      max: new Date("9999-12-31"),
      noInvalidDate: true,
    }).map((day) => day.toISOString().slice(0, 10))),
    amount: hundredths(1e15),
    shares: fc.option(fc.integer({ min: 1, max: 1e15 }).map((n) => n / 1000)),
    days: fc.maxSafeInteger(),
    isOpen: fc.boolean(),
    password: fc.constant("secret"),
  });
}

function hundredths(limit) {
  return fc.integer({ min: -limit, max: limit }).map((cents) => cents / 100);
}

async function openPostgres() {
  const database = new PGlite();
  await database.exec(postgresFunctions);
  return {
    run: (sql) => database.exec(sql),
    query: async (sql) => (await database.query(sql)).rows,
  };
}

async function openSQLite() {
  const database = new DatabaseSync(":memory:");
  database.function("hash_text", { deterministic: true }, hashText);
  return {
    run: async (sql) => database.exec(sql),
    query: async (sql) => {
      return database.prepare(sql).all().map((row) => ({ ...row }));
    },
  };
}
