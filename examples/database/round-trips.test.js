// Three promises: a valid record can always be saved, a saved row always makes
// a record, and the record that comes back is the one that was saved. These are
// the values most likely to break one of them.

import test from "node:test";
import assert from "node:assert/strict";
import {
  Model, identifier, reference, digits, uuid, text, date, boolean, decimal,
  wholeNumber, choice, optional, defaultsTo, minLength, maxLength,
} from "#/model.js";
import { createTables, fromDatabase } from "#/tables.js";
import { money } from "#/examples/viaticus/kinds.js";
import { databases, insert } from "./test-databases.js";

class Sample extends Model {
  id = identifier(digits());
  short = text(minLength(2), maxLength(5), defaultsTo("ok"));
  long = text(defaultsTo(""));
  day = date(optional());
  amount = money(defaultsTo(0));
  anyNumber = decimal(defaultsTo(0));
  whole = wholeNumber(defaultsTo(0));
  linkedID = reference(digits(), optional());
  token = reference(uuid(), optional());
  size = choice(["S", "M"], defaultsTo("S"));
  isOpen = boolean(defaultsTo(false));
}

const values = {
  short: ["ab", "abcde", "a", "abcdef", "😀", "😀😀", "😀😀😀😀😀", "éé"],
  long: [
    "", " x ", "a\r\nb", "\\", "'; --", "a\0b", "\ud800", "e\u0301",
    "👩‍👧",
  ],
  day: ["0000-01-01", "0001-01-01", "1582-10-10", "2028-02-29", "9999-12-31"],
  amount: [-0, 0.1, 1.005, 1e-7, 9_999_999_999_999.99, -9_999_999_999_999.99],
  anyNumber: [-0, 0.1 + 0.2, 1e21, Number.MAX_VALUE, Number.MIN_VALUE],
  whole: [-0, 2 ** 53 - 1, 2 ** 53, -(2 ** 53), 1e20, 0.5],
  linkedID: ["1", "999999999999999999"],
  token: ["3f2504e0-4f89-41d3-9a0c-0305e82c3301"],
  size: ["S", "M"],
  isOpen: [true, false],
};

for (const { engine, open } of databases) {
  test(`${engine.name}: valid records survive a round trip`, async function () {
    const database = await open();
    await database.run(createTables({ Sample }, engine));
    
    for (const [ name, value ] of allValues()) {
      const { valid, value: input } =
        Sample.createSchema.validate({ [name]: value });
      const shown = `${name}: ${JSON.stringify(value)}`;
      if (!valid) continue;
      
      await assert.doesNotReject(
        insert(database, engine, "Sample", input),
        `${shown} is valid, so it has to save`,
      );
      const [ row ] = await database.query(
        `select * from ${engine.quote("Sample")} order by id desc limit 1;`,
      );
      const { id, ...found } = plain(new Sample(fromDatabase(Sample, row)));
      assert.deepEqual(found, plain(input), `${shown} came back different`);
    }
    await database.close();
  });
}

test("values that no database could give back are refused", function () {
  const refused = allValues().filter(([ name, value ]) => {
    return !Sample.createSchema.test({ [name]: value });
  });
  assert.deepEqual(refused, [
    ["short", "a"],
    ["short", "abcdef"],
    ["short", "😀"],
    ["long", "a\0b"],
    ["long", "\ud800"],
    ["day", "0000-01-01"],
    ["amount", 1.005],
    ["amount", 1e-7],
    ["whole", 2 ** 53],
    ["whole", -(2 ** 53)],
    ["whole", 1e20],
    ["whole", 0.5],
  ]);
});

test("-0 is saved as 0", function () {
  const { value } = Sample.createSchema.validate({ amount: -0 });
  assert.ok(Object.is(value.amount, 0));
});

function allValues() {
  return Object.entries(values).flatMap(([ name, list ]) => {
    return list.map((value) => [name, value]);
  });
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}
