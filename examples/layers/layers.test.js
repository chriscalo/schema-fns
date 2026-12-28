import test from "node:test";
import assert from "node:assert/strict";
import { reactive } from "vue";
import { Goal } from "#/examples/goal/goal.js";
import { databases } from "#/examples/database/test-databases.js";
import {
  hashText, postgresFunctions,
} from "#/examples/fields/computed-hash.js";
import { DatabaseStore, createStoreTables } from "./database-store.js";
import { entityOperations } from "./entity-operations.js";
import { readNotes, writeNotes } from "./notes.js";
import { PageStore } from "./page-store.js";
import { createRPC, createServer } from "./rpc.js";

const boat = {
  accountID: "3", name: "Boat", startDate: "2027-01-01",
  targetDate: "2027-12-31", targetAmount: 5000,
};

for (const { engine, open } of databases) {
  if (engine.name === "MySQL") continue;
  
  test(`${engine.name}: what a page does`, async function (t) {
    const app = await startApp({ engine, open });
    const { goals } = app.openPage();
    
    await t.test("creates, gets, changes, and deletes", async function () {
      const goal = new Goal(boat);
      await goals.save(goal);
      assert.equal(goal.id, "1");
      assert.equal(goal.createdOn, "2026-12-27");
      
      const found = await goals.get("1");
      assert.ok(found instanceof Goal);
      found.name = "Car";
      assert.equal(goals.hasChanges(found), true);
      await goals.save(found);
      assert.equal(goals.hasChanges(found), false);
      
      const list = await goals.list();
      assert.deepEqual(list.map(({ name }) => name), ["Car"]);
      await goals.delete(found);
      assert.deepEqual(await goals.list(), []);
      await assert.rejects(goals.get("1"), { name: "NotFoundError" });
    });
    
    await t.test("can't save what's wrong", async function () {
      const goal = new Goal({ ...boat, name: "" });
      assert.deepEqual(Object.keys(goal.errors), ["name"]);
      const count = app.requestCount();
      await assert.rejects(goals.save(goal), hasListOfErrors);
      assert.equal(app.requestCount(), count);
      
      const saved = await create(goals);
      saved.accountID = "4";
      await assert.rejects(goals.save(saved), hasListOfErrors);
    });
    
    await t.test("shows what someone else changed", async function () {
      const { id } = await create(goals);
      const [ laptop, phone ] = [app.openPage(), app.openPage()];
      const onLaptop = await laptop.goals.get(id);
      const onPhone = await phone.goals.get(id);
      onPhone.targetAmount = 8000;
      await phone.goals.save(onPhone);
      
      onLaptop.name = "Car";
      await assert.rejects(laptop.goals.save(onLaptop), {
        name: "ChangedElsewhereError", fields: ["targetAmount"],
      });
      assert.equal(onLaptop.name, "Car");
      assert.equal(onLaptop.targetAmount, 8000);
      assert.equal((await goals.get(id)).name, "Boat");
      
      await laptop.goals.save(onLaptop);
      const saved = await goals.get(id);
      assert.deepEqual([saved.name, saved.targetAmount], ["Car", 8000]);
    });
    
    await t.test("saves once when a reply is lost", async function () {
      const count = (await goals.list()).length;
      const goal = new Goal(boat);
      app.loseNextReply();
      await assert.rejects(goals.save(goal), { name: "NoReplyError" });
      assert.equal(goal.id, null);
      
      goal.name = "Car";
      await goals.save(goal);
      assert.equal((await goals.list()).length, count + 1);
      assert.equal((await goals.get(goal.id)).name, "Car");
      
      app.loseNextReply();
      await assert.rejects(goals.delete(goal), { name: "NoReplyError" });
      await goals.delete(goal);
      assert.equal((await goals.list()).length, count);
    });
    
    await t.test("saves once when someone clicks twice", async function () {
      const count = (await goals.list()).length;
      const goal = new Goal(boat);
      await Promise.all([goals.save(goal), goals.save(goal)]);
      assert.equal((await goals.list()).length, count + 1);
    });
    
    await t.test("keeps what's typed while it's saving", async function () {
      const goal = await create(goals);
      goal.name = "Car";
      const saving = goals.save(goal);
      goal.name = "Cargo";
      await saving;
      assert.equal(goal.name, "Cargo");
      assert.equal(goals.hasChanges(goal), true);
      await goals.save(goal);
      assert.equal((await goals.get(goal.id)).name, "Cargo");
    });
    
    await t.test("a page can ask what state a goal is in", async function () {
      const goal = new Goal();
      assert.equal(goals.stateOf(goal), "new");
      Object.assign(goal, boat);
      assert.equal(goals.stateOf(goal), "changed");
      const saving = goals.save(goal);
      assert.equal(goals.stateOf(goal), "saving");
      await saving;
      assert.equal(goals.stateOf(goal), "saved");
      goal.name = "Car";
      assert.equal(goals.stateOf(goal), "changed");
      goal.name = "Boat";
      assert.equal(goals.stateOf(goal), "saved");
      
      goal.name = "Car";
      app.loseNextReply();
      await assert.rejects(goals.save(goal));
      assert.equal(goals.stateOf(goal), "unconfirmed");
      await goals.save(goal);
      await goals.delete(goal);
      assert.equal(goals.stateOf(goal), "deleted");
    });
    
    await t.test("a new version of the app goes unnoticed", async function () {
      const goal = await create(goals);
      const { record } = readNotes(goal);
      writeNotes(goal, { record, version: "from the last version" });
      goal.name = "Car";
      await goals.save(goal);
      assert.equal((await goals.get(goal.id)).name, "Car");
    });
    
    await t.test("works inside a Vue form", async function () {
      const goal = reactive(new Goal(boat));
      await goals.save(goal);
      goal.name = "Car";
      await goals.save(goal);
      assert.equal((await goals.get(goal.id)).name, "Car");
      assert.equal(goals.hasChanges(goal), false);
    });
    
    await t.test("a goal shows nothing about saving", async function () {
      const goal = await create(goals);
      const { fields } = Goal.describe();
      assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(goal))),
        Object.keys(fields));
      for (const name of ["hash", "version", "metadata", "state", "storage"]) {
        assert.equal(name in goal, false);
      }
    });
    
    await app.close();
  });
}

async function create(goals) {
  const goal = new Goal(boat);
  await goals.save(goal);
  return goal;
}

async function startApp({ engine, open }) {
  const database = await open();
  if (engine.name === "Postgres") {
    const isNew = !(await database.query(
      "select 1 from pg_proc where proname = 'hash_text';",
    )).length;
    if (isNew) await database.run(postgresFunctions);
  } else {
    database.addFunction("hash_text", hashText);
  }
  await database.run(createStoreTables({ Goal }, engine));
  
  const store = new DatabaseStore({ Model: Goal, engine, database });
  const receive = createServer({
    goal: entityOperations(store, {
      beforeSave(goal) {
        goal.createdOn ??= "2026-12-27";
      },
    }),
  });
  
  let requestCount = 0;
  let losesReply = false;
  async function send(text) {
    requestCount += 1;
    const reply = await receive(text);
    if (losesReply) {
      losesReply = false;
      throw new Error("The connection was lost.");
    }
    return reply;
  }
  
  return {
    openPage: () => ({ goals: new PageStore(Goal, createRPC("goal", send)) }),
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

test("the part that carries messages names nothing about goals", async () => {
  const { readFile } = await import("node:fs/promises");
  const read = (name) => readFile(new URL(name, import.meta.url), "utf8");
  assert.doesNotMatch(await read("rpc.js"), /goal|record|metadata|version/i);
  assert.doesNotMatch(await read("page-store.js"), /hash|sql|http/i);
});
