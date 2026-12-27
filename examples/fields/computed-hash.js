// A hash that JavaScript and a database each work out by themselves, with the
// same result. Both write the record as the same text, and then hash it:
// 
//     name=4:Boat;notes=0:;targetAmount=7:5000.00;
// 
// It has the fields that a caller can set, and that come back. An ID and other
// fields that only the store sets aren't in it: nobody's edit can overwrite
// them, so a change to one is no reason to refuse an edit.
// 
// Fields are in the order of their names. Each has the length of its value and
// then the value, so nothing in a value can look like the next field. A value
// that's null is written as `-`.

import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

export function hashText(text) {
  return bytesToHex(sha256(utf8ToBytes(text)));
};

export function hashOf(Model, record) {
  return hashText(canonicalText(Model, record));
};

export function canonicalText(Model, record) {
  return hashedFields(Model).map(function write([ name, facts ]) {
    const value = record[name];
    if (value === null) return `${name}=-;`;
    const text = facts.type === "number" ?
      value.toFixed(facts.decimalPlaces) :
      String(value);
    return `${name}=${Array.from(text).length}:${text};`;
  }).join("");
};

/** The definition of a column that a database fills in by itself. */
export function hashColumn(Model, engine) {
  const { quote } = engine;
  const guide = guides[engine.name];
  const parts = hashedFields(Model).map(function write([ name, facts ]) {
    const text = `(${guide.asText(quote(name), facts)})`;
    const written = `'${name}=' || ${guide.length}(${text}) || ':' || ${text}`;
    return `coalesce(${written}, '${name}=-') || ';'`;
  });
  return `"hash" text generated always as (\n    hash_text(\n      ` +
    `${parts.join(" ||\n      ")}\n    )\n  ) ${guide.storage}`;
};

const guides = {
  Postgres: {
    length: "char_length",
    storage: "stored",
    asText(column, { type }) {
      if (type !== "date") return `${column}::text`;
      const [ year, month, day ] = ["year", "month", "day"].map((part) => {
        return `extract(${part} from ${column})::integer::text`;
      });
      return `lpad(${year}, 4, '0') || '-' || lpad(${month}, 2, '0') || ` +
        `'-' || lpad(${day}, 2, '0')`;
    },
  },
  SQLite: {
    length: "length",
    storage: "virtual",
    asText(column, { type, decimalPlaces }) {
      if (type === "number") {
        // Without the check for null, printf() writes null as 0.
        return `case when ${column} is not null ` +
          `then printf('%.${decimalPlaces}f', ${column}) end`;
      }
      if (type !== "boolean") return `cast(${column} as text)`;
      return `case ${column} when 1 then 'true' when 0 then 'false' end`;
    },
  },
};

// Postgres can hash text, and won't use it in a column until it's told that the
// same text always gives the same hash.
export const postgresHashFunction = `
create function hash_text(value text) returns text
language sql immutable strict parallel safe
return encode(sha256(convert_to(value, 'UTF8')), 'hex');
`;

function hashedFields(Model) {
  const { fields } = Model.describe();
  return Object.entries(fields)
    .filter(([ , { identifier, outputOnly, inputOnly }]) => {
      return !identifier && !outputOnly && !inputOnly;
    })
    .map(function requireExact([ name, facts ]) {
      if (facts.type === "number" && facts.decimalPlaces === undefined) {
        throw new TypeError(`${name}: say how many decimal places it has.`);
      }
      return [name, facts];
    })
    .sort(([ a ], [ b ]) => a < b ? -1 : 1);
}
