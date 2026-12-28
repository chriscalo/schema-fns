// Runs every change on real databases with rows already in them. Afterward the
// table has to be the same as one made new, and hold the right data.

import { suite, test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import {
  model, identifier, reference, uuid, digits, text, date, boolean, choice,
  optional, defaultsTo, minLength, maxLength, min, max, moreThan, decimal,
  decimalPlaces, dateOrderRule,
} from "#/model.js";
import {
  createTables, describeTables, fromDatabase, mysql, postgres,
} from "#/tables.js";
import { planMigration, UndecidedError } from "#/migrations.js";
import { count, money, title } from "#/examples/viaticus/kinds.js";
import * as changes from "./changes.js";
import { databases, insert } from "./test-databases.js";

for (const { engine, open } of databases) {
  suite(engine.name, function () {
    for (const [ name, change ] of Object.entries(changes)) {
      test(`${name}: keeps the data and matches a new table`, async () => {
        const database = await open();
        try {
          await runChange(database, engine, change);
        } finally {
          await database.close();
        }
      });
    }
    
    test("renames, adds, and deletes whole tables", async function () {
      const database = await open();
      const small = model({
        fields: { id: identifier(digits()), name: title() },
      });
      const before = { Goal: small, Old: small };
      const after = { Target: small, New: small };
      const migration = plan(before, after, engine, {
        renamed: { Goal: "Target" },
        deleted: ["Old"],
      });
      await database.run(createTables(before, engine));
      await insert(database, engine, "Goal", { name: "Boat" });
      await database.run(migration.apply);
      assert.deepEqual(await readRows(database, engine, "Target", small), [
        { id: "1", name: "Boat" },
      ]);
      assert.deepEqual(
        withoutIndexes(await database.describe()),
        withoutIndexes(await describeNew(open, engine, after)),
      );
      await database.close();
    });
    
    test("keeps IDs that the app made", async function () {
      const id = "0198de82-b5d7-72d7-94b0-9cc6915d0ede";
      const parentID = "9b2f6c1e-1c55-4d0b-8a57-3f0d2c9f7a11";
      const fields = {
        id: identifier(uuid()),
        parentID: reference(uuid()),
        name: title(),
      };
      const before = model({ fields });
      const after = model({
        fields: { ...fields, name: title(maxLength(20)), size: count() },
      });
      const migration = plan({ Goal: before }, { Goal: after }, engine, {
        fill: { "Goal.size": 1 },
      });
      const database = await open();
      await database.run(createTables({ Goal: before }, engine));
      const row = { id, parentID, name: "Boat" };
      await insert(database, engine, "Goal", row);
      await assert.rejects(insert(database, engine, "Goal", row));
      await database.run(migration.apply);
      await assertSameAsNew(database, open, engine, { Goal: after });
      const [ found ] = await readRows(database, engine, "Goal", after);
      assert.deepEqual(plain(new after(found)), { ...row, size: 1 });
      await database.close();
    });
    
    test("never gives a deleted row's ID to a new one", async function () {
      const { before, after } = changes.addTextField;
      const database = await open();
      await database.run(createTables({ Goal: before }, engine));
      for (const name of ["Boat", "Roof"]) {
        await insert(database, engine, "Goal", { name });
      }
      await database.run(`delete from ${engine.quote("Goal")} where id = 2;`);
      await database.run(plan({ Goal: before }, { Goal: after }, engine).apply);
      await insert(database, engine, "Goal", { name: "Car" });
      const rows = await readRows(database, engine, "Goal", after);
      assert.deepEqual(rows.map(({ id }) => id), ["1", "3"]);
      await database.close();
    });
    
    test("a failed migration changes nothing", {
      skip: !engine.undoesFailedMigration,
    }, async function () {
      const { before, after, rows, toFix } = changes.lowerLimit;
      const database = await open();
      await database.run(createTables({ Goal: before }, engine));
      for (const row of rows) await insert(database, engine, "Goal", row);
      const migration = plan({ Goal: before }, { Goal: after }, engine);
      assert.equal(toFix.length, 1);
      await assert.rejects(database.run(migration.apply));
      await database.run("rollback;");
      await assertSameAsNew(database, open, engine, { Goal: before });
      const unchanged = await readRows(database, engine, "Goal", before);
      assert.equal(unchanged.length, 2);
      await database.close();
    });
    
    test("any change to any model matches a new table", async function () {
      await fc.assert(fc.asyncProperty(
        anyFields, anyFields, async function (oldFields, newFields) {
          const before = { Goal: toModel(oldFields) };
          const after = { Goal: toModel(newFields) };
          const migration = plan(before, after, engine, {
            deleted: Object.keys(oldFields)
              .filter((name) => !(name in newFields))
              .map((name) => `Goal.${name}`),
            fill: fillsFor(oldFields, newFields),
          });
          if (!migration) return;
          
          const database = await open();
          try {
            await database.run(createTables(before, engine));
            const row = rowFor(oldFields);
            if (row) await insert(database, engine, "Goal", row);
            const [ saved ] =
              await readRows(database, engine, "Goal", before.Goal);
            await database.run(migration.apply);
            await assertSameAsNew(database, open, engine, after);
            const [ kept ] =
              await readRows(database, engine, "Goal", after.Goal);
            for (const name of Object.keys(kept ?? {})) {
              if (name in saved) assert.deepEqual(kept[name], saved[name]);
            }
            if (!migration.unapply) return;
            await database.run(migration.unapply);
            await assertSameAsNew(database, open, engine, before);
          } finally {
            await database.close();
          }
        },
      ), { numRuns: 200 });
    });
  });
}

suite("what a migration has to be told", function () {
  const questions = {
    addRequiredField: [
      "Goal.priority is required, and rows that are already saved may not " +
      'have one. What should they get? fill: { "Goal.priority": … }',
    ],
    renameField: [
      "Goal.amount is gone, and targetAmount is new. Was amount renamed or " +
      'deleted? renamed: { "Goal.amount": "targetAmount" } or ' +
      'deleted: ["Goal.amount"]',
    ],
    requireField: [
      "Goal.notes is required, and rows that are already saved may not have " +
      'one. What should they get? fill: { "Goal.notes": … }',
    ],
    deleteField: [
      "Goal.color is gone. Should its data be deleted? " +
      'deleted: ["Goal.color"]',
    ],
  };
  
  for (const [ name, expected ] of Object.entries(questions)) {
    test(name, function () {
      const { before, after } = changes[name];
      assert.throws(
        () => plan({ Goal: before }, { Goal: after }, postgres),
        function isExpected(error) {
          assert.ok(error instanceof UndecidedError);
          assert.deepEqual(error.questions, expected);
          return true;
        },
      );
    });
  }
  
  test("a different kind of value", function () {
    const before = { Goal: toModel({ words: kinds.title }) };
    const after = { Goal: toModel({ words: numbers.count }) };
    assert.throws(
      () => plan(before, after, postgres),
      /Goal\.words changes from text to number/,
    );
  });
  
  test("a different kind of ID", function () {
    const before = model({ fields: { id: identifier(digits()) } });
    const after = model({ fields: { id: identifier(uuid()) } });
    assert.throws(
      () => plan({ Goal: before }, { Goal: after }, postgres),
      /Goal\.id changes from digits to uuid/,
    );
  });
  
  test("an answer that doesn't match the models", function () {
    const { before, after } = changes.renameField;
    const answers = [
      [{ renamed: { "Goal.cost": "targetAmount" } }, /there was no Goal\.cost/],
      [{ renamed: { "Goal.amount": "total" } }, /there's no Goal\.total/],
      [{ renamed: { "Goal.name": "targetAmount" } }, /still a Goal\.name/],
      [{ deleted: ["Goal.name"] }, /there's still a Goal\.name/],
      [{ fill: { "Goal.cost": 1 } }, /there's no field Goal\.cost/],
    ];
    for (const [ answer, message ] of answers) {
      assert.throws(
        () => plan({ Goal: before }, { Goal: after }, postgres, answer),
        message,
      );
    }
  });
  
  test("nothing, when nothing changed", function () {
    const { before } = changes.renameField;
    assert.equal(plan({ Goal: before }, { Goal: before }, postgres), null);
  });
});

test("MySQL says when a failure would leave part of a migration", () => {
  const { before, after, answer } = changes.addRequiredField;
  const { apply } = plan({ Goal: before }, { Goal: after }, mysql, answer);
  assert.match(apply, /^-- If one of these fails, the ones before it stay\./);
});

const kinds = {
  title: () => title(),
  shortTitle: () => title(maxLength(20)),
  notes: () => text(optional()),
  empty: () => text(maxLength(50), defaultsTo("")),
  longEmpty: () => text(minLength(2), defaultsTo("")),
  quoted: () => text(maxLength(50), defaultsTo("it's a \\ slash")),
};
const numbers = {
  money: () => money(min(0)),
  anyMoney: () => money(optional()),
  moneyFromZero: () => money(defaultsTo(0)),
  share: () => decimal(decimalPlaces(3), moreThan(0), max(99.999)),
  count: () => count(),
};
const others = {
  day: () => date(),
  anyDay: () => date(optional()),
};
const flags = { flag: () => boolean(defaultsTo(false)), yes: () => boolean() };
const choices = {
  few: () => choice(["a", "b"]),
  more: () => choice(["a", "b", "c"], optional()),
};

const anyFields = fc.record({
  words: oneOf(kinds),
  amount: oneOf(numbers),
  startDate: oneOf(others),
  endDate: oneOf(others),
  flag: oneOf(flags),
  letter: oneOf(choices),
  isOrdered: fc.boolean(),
}, { requiredKeys: ["isOrdered"], noNullPrototype: true }).map((fields) => {
  const { isOrdered, ...rest } = fields;
  const hasDates = rest.startDate && rest.endDate;
  Object.defineProperty(rest, "rules", {
    value: isOrdered && hasDates ?
      { endsAfterItStarts: dateOrderRule("startDate", "endDate") } :
      {},
  });
  return rest;
});

function oneOf(options) {
  return fc.constantFrom(...Object.keys(options)).map((name) => {
    return options[name];
  });
}

function toModel(fields) {
  const made = Object.entries(fields).map(([ name, make ]) => [name, make()]);
  return model({
    fields: { id: identifier(digits()), ...Object.fromEntries(made) },
    rules: fields.rules ?? {},
  });
}

// Values that every kind above allows
const values = {
  words: "Boat", amount: 1, startDate: "2027-01-01", endDate: "2027-12-31",
  flag: true, letter: "a",
};

function rowFor(fields) {
  const names = Object.keys(fields);
  if (names.length === 0) return null;
  return Object.fromEntries(names.map((name) => [name, values[name]]));
}

function fillsFor(oldFields, newFields) {
  const { fields } = toModel(newFields).describe();
  return Object.fromEntries(Object.keys(newFields)
    .filter((name) => !fields[name].optional)
    .map((name) => [`Goal.${name}`, values[name]]));
}

async function runChange(database, engine, change) {
  const { rows, toFix = [], fix, expected } = change;
  const { quote, literal } = engine;
  const before = { Goal: change.before };
  const after = { Goal: change.after };
  const migration = plan(before, after, engine, change.answer);
  
  await database.run(createTables(before, engine));
  for (const row of rows) await insert(database, engine, "Goal", row);
  const saved = await readRows(database, engine, "Goal", change.before);
  
  const found = await database.query(migration.rowsToFixBeforeApply ?? "");
  assert.deepEqual(
    found.map(({ problem, id }) => ({ problem, id: String(id) })),
    toFix,
  );
  for (const { id } of toFix) {
    const values = Object.entries(fix)
      .map(([ name, value ]) => `${quote(name)} = ${literal(value)}`);
    await database.run(
      `update ${quote("Goal")} set ${values.join(", ")} where id = ${id};`,
    );
  }
  
  await database.run(migration.apply);
  assert.deepEqual(
    await readRows(database, engine, "Goal", change.after),
    expected.map((row, index) => sortKeys({ id: String(index + 1), ...row })),
  );
  await assertSameAsNew(database, findOpen(engine), engine, after);
  
  if (!migration.unapply) return;
  assert.deepEqual(
    await database.query(migration.rowsToFixBeforeUnapply ?? ""),
    [],
  );
  await database.run(migration.unapply);
  await assertSameAsNew(database, findOpen(engine), engine, before);
  const isLossless = !change.answer && !change.fix;
  if (isLossless) {
    assert.deepEqual(
      await readRows(database, engine, "Goal", change.before),
      saved,
    );
  }
}

function findOpen(engine) {
  return databases.find((database) => database.engine === engine).open;
}

async function assertSameAsNew(database, open, engine, models) {
  const description = withoutIndexes(await database.describe());
  assert.deepEqual(
    description,
    withoutIndexes(await describeNew(open, engine, models)),
  );
}

async function describeNew(open, engine, models) {
  const database = await open("spare");
  try {
    await database.run(createTables(models, engine));
    return await database.describe();
  } finally {
    await database.close();
  }
}

// SQLite keeps its own table of the last IDs once there's something to count.
function withoutIndexes(description) {
  return description.filter(({ name }) => !name.startsWith("sqlite_"));
}

async function readRows(database, engine, table, model) {
  const rows = await database.query(
    `select * from ${engine.quote(table)} order by id;`,
  );
  return rows.map((row) => sortKeys(fromDatabase(model, row)));
}

function sortKeys(row) {
  return Object.fromEntries(Object.entries(row).sort());
}

function plan(before, after, engine, answer = {}) {
  return planMigration({
    before: describeTables(before),
    after: describeTables(after),
    engine,
    ...answer,
  });
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}
