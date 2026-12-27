// Copies the prototype's code, and the SQL that it writes, into Markdown pages
// that are easy to read on a phone. Run it after changing the code:
// node examples/make-pages.js

import { readFile, writeFile } from "node:fs/promises";
import { planMigration } from "#/migrations.js";
import {
  createTables, describeTables, mysql, postgres, sqlite,
} from "#/tables.js";
import { Goal } from "./goal/goal.js";
import * as changes from "./database/changes.js";

const repository = new URL("../", import.meta.url);

export const pages = {
  "goal-model.md": goalPage,
  "every-viaticus-model.md": modelsPage,
  "kinds-of-field.md": kindsPage,
  "tables.md": tablesPage,
  "migrations.md": migrationsPage,
  "how-a-model-works.md": modelPage,
};

// The order that the page shows them in
const changeTitles = {
  addTextField: "Add text that can be left empty",
  addOptionalField: "Add a field that can be null",
  addRequiredField: "Add a required field",
  addFieldWithDefault: "Add a field with a default",
  renameField: "Rename a field",
  lowerLimit: "Lower a limit",
  requireField: "Make an optional field required",
  deleteField: "Delete a field",
  addRule: "Add a rule between fields",
  replaceField: "Replace a field with one worked out from it",
  severalChanges: "Several changes at once",
};

const isRunDirectly = process.argv[1] === import.meta.filename;
if (isRunDirectly) {
  for (const [ name, makePage ] of Object.entries(pages)) {
    const file = new URL(`./pages/${name}`, import.meta.url);
    await writeFile(file, await makePage());
  }
}

async function goalPage() {
  const path = "examples/goal/goal.js";
  return page("A goal model", [
    copiedFrom(path),
    javascript(withoutImports(await readSource(path))),
    "## Using it",
    javascript(`
const goal = new Goal(record); // an error if anything's wrong

goal.name;                     // "Boat"
goal.amountToSave;             // 5000
goal.name = "Car";             // checked when it's handed off

goal.patch({ name: "Car" });   // another Goal, already checked

Goal.createSchema.validate(input);
Goal.updateSchema.validate(input);
Goal.patchSchema.validate(input);
Goal.outputSchema.validate(goal);

createTables({ Goal }, postgres);
`),
  ]);
}

async function modelsPage() {
  const path = "examples/viaticus/models.js";
  const models = splitExports(await readSource(path));
  return page("Every Viaticus model", [
    copiedFrom(path),
    ...models.flatMap(({ name, code }) => [`## ${name}`, javascript(code)]),
  ]);
}

async function kindsPage() {
  const path = "examples/viaticus/kinds.js";
  return page("The kinds of field that Viaticus models share", [
    copiedFrom(path),
    javascript(withoutImports(await readSource(path))),
  ]);
}

function tablesPage() {
  return page("The goals table in each database", [
    "Written by `createTables({ Goal }, postgres)`, and the same for `mysql` " +
    "and `sqlite`. Every check has a name, so a migration can find it later.",
    ...[postgres, mysql, sqlite].flatMap((engine) => [
      `## ${engine.name}`,
      sql(createTables({ Goal }, engine)),
    ]),
  ]);
}

async function migrationsPage() {
  const code = await readSource("examples/database/changes.js");
  const sources = Object.fromEntries(splitExports(code).map((change) => {
    return [change.name, change.code];
  }));
  const sections = Object.entries(changeTitles).flatMap(([ name, title ]) => {
    return [
      `## ${title}`,
      ...describeChange(changes[name], sources[name]),
    ];
  });
  return page("Migrations, by example", [
    "Each migration compares the tables that the models needed last time, " +
    "saved in the repo as JSON, with what they need now. It writes the SQL " +
    "to a file to be read before it runs.",
    "On disk it would look like this, in the folders that Viaticus has now:",
    "```\nmigrations/\n  20261226T193000Z Rename Goal.amount/\n" +
    "    apply.sql\n    unapply.sql\n    rows-to-fix.sql  (only if needed)\n" +
    "    tables.json      (what the models need now)\n```",
    "When the models can't say what to do with saved data, it stops and " +
    "asks. The answer goes in the migration.",
    ...sections,
    "## The same change in MySQL and SQLite",
    "This is \"Add a required field\" again. MySQL can't undo a migration " +
    "that fails partway, so the file says so. SQLite can't change a column " +
    "or a check, so the table is copied into a new one.",
    ...[mysql, sqlite].flatMap((engine) => [
      `### ${engine.name}`,
      sql(plan(changes.addRequiredField, engine).apply),
    ]),
  ]);
}

function describeChange(change, source) {
  const parts = [javascript(modelsIn(source))];
  try {
    plan({ ...change, answer: {} }, postgres);
  } catch (error) {
    parts.push("It stops and asks:");
    parts.push(...error.questions.map((question) => `> ${question}`)
      .join("\n>\n")
      .split("\n\n"));
    parts.push("The answer:", javascript(answerIn(source)));
  }
  
  const { apply, unapply, rowsToFixBeforeApply } = plan(change, postgres);
  if (rowsToFixBeforeApply) {
    parts.push(
      "Before it runs, this has to find nothing:",
      sql(rowsToFixBeforeApply),
    );
  }
  parts.push("To apply it:", sql(apply));
  parts.push(...(unapply ?
    ["To undo it:", sql(unapply)] :
    ["It can't be undone, except from a backup: the deleted field was " +
      "required, and its values are gone."]));
  return parts;
}

function plan({ before, after, answer }, engine) {
  return planMigration({
    before: describeTables({ Goal: before }),
    after: describeTables({ Goal: after }),
    engine,
    ...answer,
  });
}

function modelsIn(source) {
  const start = source.indexOf("  before:");
  const end = source.search(/^ {2}(answer|rows): /m);
  return dedent(source.slice(start, end));
}

function answerIn(source) {
  const start = source.indexOf("  answer:");
  return dedent(source.slice(start, source.indexOf("  rows:")));
}

function dedent(code) {
  return code.replace(/^ {2}/gm, "");
}

async function modelPage() {
  const path = "model.js";
  const sections = (await readSource(path)).split("\n\n\n").slice(1);
  const titles = [
    "The `Model` class, and how fields get their values",
    "The kinds of field",
    "Attributes: what a caller can do with a field",
    "Checks",
    "Rules between two fields",
    "Errors",
    "What a model's fields and rules turn into",
    "Checking the input to an operation",
    "Describing a field and a rule as plain data",
    "Small helpers",
  ];
  if (sections.length !== titles.length) {
    throw new Error("model.js has changed. Give each of its parts a title.");
  }
  return page("How a model works", [
    copiedFrom(path),
    ...sections.flatMap((section, index) => {
      return [`## ${titles[index]}`, javascript(section)];
    }),
  ]);
}

async function readSource(path) {
  return await readFile(new URL(path, repository), "utf8");
}

function withoutImports(code) {
  return code.replace(/^import [\s\S]*?;\n/gm, "").replace(/\n{3,}/g, "\n\n");
}

function splitExports(code) {
  return withoutImports(code)
    .split(/\n\n(?=export )/)
    .slice(1)
    .map((part) => {
      const [ , name ] = part.match(/(?:const|class) (\w+)/);
      return { name, code: part };
    });
}

function copiedFrom(path) {
  return `Copied from [\`${path}\`](/${path}).`;
}

function javascript(code) {
  return `\`\`\`javascript\n${code.trim()}\n\`\`\``;
}

function sql(code) {
  return `\`\`\`sql\n${code.trim()}\n\`\`\``;
}

function page(title, parts) {
  return `${[`# ${title}`, ...parts].join("\n\n")}\n`;
}
