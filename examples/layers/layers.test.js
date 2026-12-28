import test from "node:test";
import assert from "node:assert/strict";
import { reactive } from "vue";
import { Goal } from "#/examples/goal/goal.js";
import { databases } from "#/examples/database/test-databases.js";
import {
  hashText, postgresFunctions,
} from "#/examples/fields/computed-hash.js";
import { createDatabaseRecords, createAllTables } from "./database.js";
import { createOperations } from "./operations.js";
import { NoReplyError } from "./errors.js";
import { Repository } from "./repository.js";
import { readNotes, writeNotes } from "./notes.js";
import { createRPC, createServer, callDirectly } from "./rpc.js";

const boat = {
  accountID: "3", name: "Boat", startDate: "2027-01-01",
  targetDate: "2027-12-31", targetAmount: 5000,
};

// The same tests, on the same class, wherever the repository is
const places = { "a browser": "browser", "Node.js": "node" };

for (const { engine, open } of databases) {
  if (engine.name === "MySQL") continue;
  
  for (const [ name, place ] of Object.entries(places)) {
    test(`a repository in ${name}, with ${engine.name}`, async function (t) {
      await testRepository(t, await startApp({ engine, open, place }));
    });
  }
}

async function testRepository(t, app) {
  const repository = app.openRepository();
  
  await t.test("creates, gets, changes, and deletes", async function () {
    const goal = new Goal(boat);
    await repository.save(goal);
    assert.equal(goal.id, "1");
    assert.equal(goal.createdOn, "2026-12-27");
    
    const found = await repository.get(Goal, "1");
    assert.ok(found instanceof Goal);
    found.name = "Car";
    assert.equal(repository.hasChanges(found), true);
    await repository.save(found);
    assert.equal(repository.hasChanges(found), false);
    
    const list = await repository.list(Goal);
    assert.deepEqual(list.map(({ name }) => name), ["Car"]);
    await repository.delete(found);
    assert.deepEqual(await repository.list(Goal), []);
    await assert.rejects(repository.get(Goal, "1"), { name: "NotFoundError" });
  });
  
  await t.test("can't save what's wrong", async function () {
    const goal = new Goal({ ...boat, name: "" });
    assert.deepEqual(Object.keys(goal.errors), ["name"]);
    const count = app.requestCount();
    await assert.rejects(repository.save(goal), hasListOfErrors);
    assert.equal(app.requestCount(), count);
    
    const saved = await create(repository);
    saved.accountID = "4";
    await assert.rejects(repository.save(saved), hasListOfErrors);
  });
  
  await t.test("shows what someone else changed", async function () {
    const { id } = await create(repository);
    const [ laptop, phone ] = [app.openRepository(), app.openRepository()];
    const onLaptop = await laptop.get(Goal, id);
    const onPhone = await phone.get(Goal, id);
    onPhone.targetAmount = 8000;
    await phone.save(onPhone);
    
    onLaptop.name = "Car";
    await assert.rejects(laptop.save(onLaptop), {
      name: "ChangedElsewhereError", fields: ["targetAmount"],
    });
    assert.equal(onLaptop.name, "Car");
    assert.equal(onLaptop.targetAmount, 8000);
    assert.equal((await repository.get(Goal, id)).name, "Boat");
    
    await laptop.save(onLaptop);
    const saved = await repository.get(Goal, id);
    assert.deepEqual([saved.name, saved.targetAmount], ["Car", 8000]);
  });
  
  await t.test("saves once when a reply is lost", async function () {
    const count = (await repository.list(Goal)).length;
    const goal = new Goal(boat);
    app.loseNextReply();
    await assert.rejects(repository.save(goal), { name: "NoReplyError" });
    assert.equal(goal.id, null);
    
    goal.name = "Car";
    await repository.save(goal);
    assert.equal((await repository.list(Goal)).length, count + 1);
    assert.equal((await repository.get(Goal, goal.id)).name, "Car");
    
    app.loseNextReply();
    await assert.rejects(repository.delete(goal), { name: "NoReplyError" });
    await repository.delete(goal);
    assert.equal((await repository.list(Goal)).length, count);
  });
  
  await t.test("saves once when someone clicks twice", async function () {
    const count = (await repository.list(Goal)).length;
    const goal = new Goal(boat);
    await Promise.all([repository.save(goal), repository.save(goal)]);
    assert.equal((await repository.list(Goal)).length, count + 1);
  });
  
  await t.test("keeps what's typed while it's saving", async function () {
    const goal = await create(repository);
    goal.name = "Car";
    const saving = repository.save(goal);
    goal.name = "Cargo";
    await saving;
    assert.equal(goal.name, "Cargo");
    assert.equal(repository.hasChanges(goal), true);
    await repository.save(goal);
    assert.equal((await repository.get(Goal, goal.id)).name, "Cargo");
  });
  
  await t.test("a page can ask what state a goal is in", async function () {
    const goal = new Goal();
    assert.equal(repository.stateOf(goal), "new");
    Object.assign(goal, boat);
    assert.equal(repository.stateOf(goal), "changed");
    const saving = repository.save(goal);
    assert.equal(repository.stateOf(goal), "saving");
    await saving;
    assert.equal(repository.stateOf(goal), "saved");
    goal.name = "Car";
    assert.equal(repository.stateOf(goal), "changed");
    goal.name = "Boat";
    assert.equal(repository.stateOf(goal), "saved");
    
    goal.name = "Car";
    app.loseNextReply();
    await assert.rejects(repository.save(goal));
    assert.equal(repository.stateOf(goal), "unconfirmed");
    await repository.save(goal);
    await repository.delete(goal);
    assert.equal(repository.stateOf(goal), "deleted");
  });
  
  await t.test("a new version of the app goes unnoticed", async function () {
    const goal = await create(repository);
    const { record } = readNotes(goal);
    writeNotes(goal, { record, version: "from the last version" });
    goal.name = "Car";
    await repository.save(goal);
    assert.equal((await repository.get(Goal, goal.id)).name, "Car");
  });
  
  await t.test("works inside a Vue form", async function () {
    const goal = reactive(new Goal(boat));
    await repository.save(goal);
    goal.name = "Car";
    await repository.save(goal);
    assert.equal((await repository.get(Goal, goal.id)).name, "Car");
    assert.equal(repository.hasChanges(goal), false);
  });
  
  await t.test("a goal shows nothing about saving", async function () {
    const goal = await create(repository);
    const { fields } = Goal.describe();
    assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(goal))),
      Object.keys(fields));
    for (const name of ["hash", "version", "metadata", "state", "storage"]) {
      assert.equal(name in goal, false);
    }
  });
  
  await app.close();
}

async function create(repository) {
  const goal = new Goal(boat);
  await repository.save(goal);
  return goal;
}

async function startApp({ engine, open, place }) {
  const database = await open();
  if (engine.name === "Postgres") {
    const functions = await database.query(
      "select 1 from pg_proc where proname = 'hash_text';",
    );
    if (functions.length === 0) await database.run(postgresFunctions);
  } else {
    database.addFunction("hash_text", hashText);
  }
  await database.run(createAllTables([Goal], engine));
  
  const records = createDatabaseRecords(Goal, { engine, database });
  const services = {
    Goal: createOperations(Goal, records, {
      beforeSave(goal) {
        goal.createdOn ??= "2026-12-27";
      },
    }),
  };
  
  let requestCount = 0;
  let losesReply = false;
  async function count(call) {
    requestCount += 1;
    const reply = await call();
    if (losesReply) {
      losesReply = false;
      throw new NoReplyError();
    }
    return reply;
  }
  
  const receive = createServer(services);
  const sources = {
    browser: createRPC((text) => count(() => receive(text))),
    node: { Goal: countCalls(callDirectly(services).Goal) },
  };
  function countCalls(operations) {
    return Object.fromEntries(
      Object.entries(operations).map(([ name, call ]) => {
        return [name, (input) => count(() => call(input))];
      }),
    );
  }
  
  return {
    openRepository: () => new Repository({
      models: { Goal }, source: sources[place],
    }),
    requestCount: () => requestCount,
    loseNextReply() {
      losesReply = true;
    },
    close: () => database.close(),
  };
}

function hasListOfErrors({ errors }) {
  return errors.length > 0;
}

test("a repository only takes its own models", async function () {
  class Other extends Goal {}
  const repository = new Repository({ models: { Goal }, source: {} });
  await assert.rejects(repository.get(Other, "1"), TypeError);
});

test("each part leaves the others' concerns alone", async () => {
  const { readFile } = await import("node:fs/promises");
  const read = (name) => readFile(new URL(name, import.meta.url), "utf8");
  assert.doesNotMatch(await read("rpc.js"), /goal|record|metadata|version/i);
  assert.doesNotMatch(await read("repository.js"), /hash|sql|http/i);
});
