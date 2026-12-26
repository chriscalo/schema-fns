// Copies the prototype's code into Markdown pages, which are easier to read on
// a phone. Run it after changing the code: node examples/make-pages.js

import { readFile, writeFile } from "node:fs/promises";

const repository = new URL("../", import.meta.url);

export const pages = {
  "models-as-functions.md": modelsPage("As functions", "functions"),
  "models-as-objects.md": modelsPage("As objects", "object"),
  "models-as-classes.md": modelsPage("As classes", "class"),
  "kinds-of-field.md": kindsPage,
  "how-a-model-works.md": modelPage,
};

const isRunDirectly = process.argv[1] === import.meta.filename;
if (isRunDirectly) {
  for (const [ name, makePage ] of Object.entries(pages)) {
    const file = new URL(`./pages/${name}`, import.meta.url);
    await writeFile(file, await makePage());
  }
}

function modelsPage(style, file) {
  return async function makePage() {
    const path = `examples/viaticus/models.${file}.js`;
    const code = withoutImports(await readSource(path));
    const start = code.search(/^export /m);
    const ownKinds = code.slice(code.indexOf("\n") + 1, start)
      .replace(/^\/\/ .*$/gm, "")
      .trim();
    const models = code.slice(start).split(/\n\n(?=export )/);
    return page(`Every Viaticus model: ${style.toLowerCase()}`, path, [
      ...models.map((model) => [nameOfModel(model), model]),
      ...(ownKinds ? [["The kinds of field, as classes", ownKinds]] : []),
    ]);
  };
}

async function kindsPage() {
  const path = "examples/viaticus/kinds.js";
  const code = withoutImports(await readSource(path));
  const [ limits, ...kinds ] = code.split(/\n\n(?=\/\*\*|export )/);
  return page("The kinds of field that models share", path, [
    ["The largest values", limits.slice(limits.indexOf("// What"))],
    ...kinds.map((kind) => {
      return [`\`${kind.match(/function (\w+)/)[1]}()\``, kind];
    }),
  ]);
}

async function modelPage() {
  const path = "model.js";
  const sections = (await readSource(path)).split("\n\n\n").slice(1);
  const titles = [
    "`model()` and the `Model` class",
    "What a caller can do with a field",
    "Field classes",
    "Rules between two fields",
    "Errors",
    "What a model can do",
    "One field",
    "Checking the input to an operation",
    "Working out a field's limits from its checks",
    "Connecting a rule to its fields",
    "Turning a class into a model",
    "Small helpers",
  ];
  if (sections.length !== titles.length) {
    throw new Error("model.js has changed. Give each of its parts a title.");
  }
  return page("How a model works", path, sections.map((section, index) => {
    return [titles[index], section];
  }));
}

async function readSource(path) {
  return await readFile(new URL(path, repository), "utf8");
}

function withoutImports(code) {
  return code.replace(/^import [\s\S]*?;\n/gm, "");
}

function nameOfModel(code) {
  return code.match(/(\w+)Model/)[1].replace(/(?<=[a-z])(?=[A-Z])/g, " ");
}

function page(title, path, sections) {
  const parts = [
    `# ${title}`,
    `Copied from [\`${path}\`](/${path}).`,
    ...sections.map(([ heading, code ]) => {
      return `## ${heading}\n\n\`\`\`javascript\n${code.trim()}\n\`\`\``;
    }),
  ];
  return `${parts.join("\n\n")}\n`;
}
