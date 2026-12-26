// Runs the form in EditGoal.vue in a simulated browser: typing, saving, and
// showing what's wrong.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile, rm, writeFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { compileScript, parse } from "@vue/compiler-sfc";

const compiledFile = new URL("./EditGoal.compiled.js", import.meta.url);
const goal = {
  id: 7,
  accountID: 3,
  name: "Boat",
  startDate: "2027-01-01",
  startAmount: 0,
  targetDate: "2027-12-31",
  targetAmount: 5000,
  notes: null,
  createdOn: "2026-12-26",
};

let EditGoal, mount, flushPromises;

before(async function () {
  const { window } = new JSDOM("<!doctype html><body></body>");
  for (const name of ["document", "Element", "HTMLElement", "SVGElement",
    "Node", "Event", "HTMLInputElement"]) {
    globalThis[name] = window[name];
  }
  globalThis.window = window;
  await compileComponent();
  ({ default: EditGoal } = await import(compiledFile));
  ({ mount, flushPromises } = await import("@vue/test-utils"));
});

after(async function () {
  await rm(compiledFile, { force: true });
});

test("each input gets its limits from the model", function () {
  const { form } = open();
  assert.deepEqual(attributes(form, "name"), {
    name: "name", type: "text", required: "", maxlength: "191",
  });
  assert.deepEqual(attributes(form, "targetDate"), {
    name: "targetDate", type: "date", required: "",
  });
  assert.equal(attributes(form, "targetAmount").step, "0.01");
  assert.equal(attributes(form, "targetAmount").min, "0");
});

test("the form can be saved only once something has changed", async function () {
  const { form } = open();
  const button = form.find("button").element;
  assert.equal(button.disabled, true);
  await form.find("[name=name]").setValue("Car");
  assert.equal(button.disabled, false);
  await form.find("[name=name]").setValue("Boat");
  assert.equal(button.disabled, true);
});

test("a valid change is sent, with only what an update takes", async function () {
  const { form, sent } = open();
  await form.find("[name=targetAmount]").setValue("6000.50");
  await submit(form);
  const { accountID, createdOn, ...editable } = goal;
  assert.deepEqual(sent, [{ ...editable, targetAmount: 6000.5 }]);
  assert.deepEqual(messages(form), []);
});

test("a problem shows by its field, and nothing is sent", async function () {
  const { form, sent } = open();
  await form.find("[name=name]").setValue("");
  await form.find("[name=targetDate]").setValue("2026-06-01");
  assert.deepEqual(messages(form), []);
  await submit(form);
  assert.deepEqual(messages(form), [
    "name is required",
    "targetDate must be after startDate",
  ]);
  assert.deepEqual(sent, []);
  
  await form.find("[name=name]").setValue("Car");
  await form.find("[name=targetDate]").setValue("2028-06-01");
  assert.deepEqual(messages(form), []);
});

test("a problem from the server shows the same way", async function () {
  const error = { errors: [{ path: ["name"], message: "name is taken" }] };
  const { form } = open({ ok: false, error });
  await form.find("[name=name]").setValue("Car");
  await submit(form);
  assert.deepEqual(messages(form), ["name is taken"]);
});

function open(response = { ok: true }) {
  const sent = [];
  async function save(input) {
    sent.push(input);
    return response;
  }
  const form = mount(EditGoal, { props: { goal, save } });
  return { form, sent };
}

async function submit(form) {
  await form.find("form").trigger("submit");
  await flushPromises();
}

function messages(form) {
  return form.findAll("em").map((message) => message.text()).filter(Boolean);
}

function attributes(form, name) {
  return form.find(`[name=${name}]`).attributes();
}

async function compileComponent() {
  const url = new URL("./EditGoal.vue", import.meta.url);
  const { descriptor } = parse(await readFile(url, "utf8"));
  const { content } = compileScript(descriptor, {
    id: "edit-goal",
    inlineTemplate: true,
  });
  await writeFile(compiledFile, content);
}
