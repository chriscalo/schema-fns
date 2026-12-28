import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pages } from "./make-pages.js";

for (const [ name, makePage ] of Object.entries(pages)) {
  test(`${name} matches the code`, async function () {
    const file = new URL(`./pages/${name}`, import.meta.url);
    assert.equal(
      await readFile(file, "utf8"),
      await makePage(),
      "Run: node examples/make-pages.js",
    );
  });
}
