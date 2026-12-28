import test from "node:test";
import assert from "node:assert/strict";
import {
  Model, identifier, digits, text, date, boolean, optional, defaultsTo,
} from "#/model.js";
import { createTables } from "#/tables.js";
import { money } from "#/examples/viaticus/kinds.js";
import { databases, insert } from "#/examples/database/test-databases.js";
import { hashOf } from "./computed-hash.js";
import { rowCodec, postgresColumns, sqliteColumns } from "./codec.js";

class Goal extends Model {
  id = identifier(digits());
  name = text();
  targetDate = date();
  targetAmount = money();
  finishedOn = date(optional());
  notes = text(defaultsTo(""));
  include = boolean();
}

const goals = [
  {
    id: "1", name: "Boat", targetDate: "2027-12-31", targetAmount: 5000.1,
    finishedOn: null, notes: "", include: true,
  },
  {
    id: "2", name: "Car", targetDate: "2028-02-29", targetAmount: 0,
    finishedOn: "2027-01-01", notes: "Blue", include: false,
  },
];

const columnsFor = { Postgres: postgresColumns, SQLite: sqliteColumns };

for (const { engine, open } of databases.filter(hasColumns)) {
  test(`${engine.name}: what's saved is what comes back`, async function () {
    const codec = rowCodec(Goal, columnsFor[engine.name]);
    const database = await open();
    await database.run(createTables({ Goal }, engine));
    
    for (const goal of goals) {
      const { id, ...row } = codec.encode(new Goal(goal));
      await insert(database, engine, "Goal", row);
    }
    
    const rows = await database.query(`select * from "Goal" order by id;`);
    const found = rows.map(codec.decode);
    assert.ok(found.every((goal) => goal instanceof Goal));
    assert.deepEqual(found.map(plain), goals);
    for (const [ index, goal ] of goals.entries()) {
      assert.equal(hashOf(Goal, found[index]), hashOf(Goal, goal));
    }
    await database.close();
  });
}

test("a goal that's wrong is never encoded", function () {
  const goal = new Goal(goals[0]);
  goal.name = 5;
  const { encode } = rowCodec(Goal, postgresColumns);
  assert.throws(() => encode(goal));
});

function hasColumns({ engine }) {
  return engine.name in columnsFor;
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}
