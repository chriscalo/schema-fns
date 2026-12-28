// Runs GoalForm.vue in a simulated browser, on a repository that keeps its
// records in memory.

import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFile, rm, writeFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { compileScript, parse } from "@vue/compiler-sfc";
import { Goal } from "#/examples/goal/goal.js";
import { createMemoryRecords } from "#/examples/layers/memory.js";
import { createOperations } from "#/examples/layers/operations.js";
import { NoReplyError } from "#/examples/layers/errors.js";
import { Repository } from "#/examples/layers/repository.js";
import { createRPC, createServer } from "#/examples/layers/rpc.js";

const components = ["EntityForm", "Field", "GoalForm"];
let GoalForm, mount, flushPromises;
let repository, other, losesReply;

before(async function () {
  const { window } = new JSDOM("<!doctype html><body></body>");
  for (const name of ["document", "Element", "HTMLElement", "SVGElement",
    "Node", "Event", "HTMLInputElement", "Document", "ShadowRoot"]) {
    globalThis[name] = window[name];
  }
  globalThis.window = window;
  await Promise.all(components.map(compileComponent));
  ({ default: GoalForm } = await import("./GoalForm.compiled.js"));
  ({ mount, flushPromises } = await import("@vue/test-utils"));
});

after(async function () {
  await Promise.all(components.map((name) => rm(compiled(name))));
});

beforeEach(async function () {
  losesReply = false;
  const receive = createServer({
    Goal: createOperations(Goal, createMemoryRecords(Goal), {
      beforeSave(goal) {
        goal.createdOn ??= "2026-12-27";
      },
    }),
  });
  const source = createRPC(async function send(text) {
    const reply = await receive(text);
    if (!losesReply) return reply;
    losesReply = false;
    throw new NoReplyError();
  });
  [repository, other] = [1, 2].map(() => {
    return new Repository({ models: { Goal }, source });
  });
  await repository.save(new Goal({
    accountID: "3", name: "Boat", startDate: "2027-01-01",
    targetDate: "2027-12-31", targetAmount: 5000,
  }));
});

test("editing a goal", async function () {
  const form = await open({ id: "1" });
  assert.equal(form.find("h1").text(), "Edit Goal");
  assert.equal(form.find("[name=name]").element.value, "Boat");
  await fill(form, { name: "Car", targetAmount: "6000.5" });
  assert.match(form.text(), /Left to save: \$6000\.50/);
  await save(form);
  assert.equal(form.emitted("saved").length, 1);
  const saved = await repository.get(Goal, "1");
  assert.deepEqual([saved.name, saved.targetAmount], ["Car", 6000.5]);
});

test("each input gets its limits from the model", async function () {
  const form = await open({ id: "1" });
  const { maxlength, type } = form.find("[name=name]").attributes();
  assert.deepEqual([maxlength, type], ["191", "text"]);
  const amount = form.find("[name=targetAmount]").attributes();
  assert.deepEqual([amount.min, amount.step], ["0", "0.01"]);
});

test("problems show by their fields, after a try at saving", async function () {
  const form = await open({ id: "1" });
  await fill(form, { name: "", targetDate: "2026-06-01" });
  assert.deepEqual(problems(form), []);
  await save(form);
  assert.deepEqual(problems(form), [
    "Name is required", "Target date must be after start date",
  ]);
  assert.equal(form.emitted("saved"), undefined);
  await fill(form, { name: "Car", targetDate: "2028-06-01" });
  assert.deepEqual(problems(form), []);
});

test("someone else changed it first", async function () {
  const form = await open({ id: "1" });
  const elsewhere = await other.get(Goal, "1");
  elsewhere.targetAmount = 8000;
  await other.save(elsewhere);
  
  await fill(form, { name: "Car" });
  await save(form);
  assert.equal(notice(form),
    "This was changed somewhere else after you opened it, so it hasn't been " +
    "saved yet. The new target amount is filled in. Check the form, and then " +
    "save again.");
  assert.equal(form.find("[name=name]").element.value, "Car");
  assert.equal(form.find("[name=targetAmount]").element.value, "8000");
  
  await save(form);
  const saved = await repository.get(Goal, "1");
  assert.deepEqual([saved.name, saved.targetAmount], ["Car", 8000]);
});

test("the connection is lost", async function () {
  const form = await open({ id: "1" });
  await fill(form, { name: "Car" });
  losesReply = true;
  await save(form);
  assert.match(notice(form), /^The connection was lost/);
  await save(form);
  assert.equal(form.emitted("saved").length, 1);
  assert.equal(form.find(".notice").exists(), false);
});

test("a problem with a field that isn't in the form", async function () {
  const form = await open({});
  assert.equal(form.find("h1").text(), "New Goal");
  await fill(form, { name: "Trip", targetAmount: "900" });
  await save(form);
  assert.equal(notice(form), "This can't be saved: accountID is required.");
  assert.equal(form.emitted("saved"), undefined);
});

test("creating a goal", async function () {
  const form = await open({ accountID: "3" });
  await fill(form, { name: "Trip", targetAmount: "900" });
  await save(form);
  const names = (await repository.list(Goal)).map(({ name }) => name);
  assert.deepEqual(names, ["Boat", "Trip"]);
});

test("a goal that's gone", async function () {
  const form = await open({ id: "99" });
  assert.equal(notice(form), "This doesn't exist. It may have been deleted.");
});

async function open(props) {
  const form = mount(GoalForm, { props, global: { provide: { repository } } });
  await flushPromises();
  return form.findComponent({ name: "EntityForm" });
}

async function fill(form, values) {
  for (const [ name, value ] of Object.entries(values)) {
    await form.find(`[name=${name}]`).setValue(value);
  }
}

async function save(form) {
  await form.find("form").trigger("submit");
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 5));
  await flushPromises();
}

function problems(form) {
  return form.findAll("em").map((problem) => problem.text());
}

function notice(form) {
  return form.find(".notice").text();
}

function compiled(name) {
  return new URL(`./${name}.compiled.js`, import.meta.url);
}

async function compileComponent(name) {
  const source =
    await readFile(new URL(`./${name}.vue`, import.meta.url), "utf8");
  const { descriptor } = parse(source, { filename: `${name}.vue` });
  const { content } = compileScript(descriptor, {
    id: name, inlineTemplate: true,
  });
  await writeFile(compiled(name), content.replaceAll('.vue"', '.compiled.js"'));
}
