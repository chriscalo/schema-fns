// A hash that JavaScript and a database each work out by themselves, with the
// same result. Both write the record as the same YAML, and hash that with
// SHA-256:
// 
//     name: "Boat"
//     notes: ""
//     targetAmount: 5000
// 
// YAML has many ways to write a value, so this always uses the same one: fields
// in the order of their names, and each value the way that JSON writes it. It
// has the fields that a caller can set, and that come back. An ID and other
// fields that only the store sets aren't in it: nobody's edit can overwrite
// them, so a change to one is no reason to refuse an edit.

import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

// Within both of these, every database writes a number the way JavaScript does.
// Past 6 decimal places, JavaScript writes 1e-7. Past 15 digits in all, SQLite
// can write 0.60126 as 0.601259.
const MOST_DECIMAL_PLACES = 6;
const MOST_DIGITS = 15;

export function hashText(text) {
  return bytesToHex(sha256(utf8ToBytes(text)));
};

export function hashOf(Model, record) {
  return hashText(canonicalYAML(Model, record));
};

export function canonicalYAML(Model, record) {
  return hashedFields(Model).map(function write([ name ]) {
    return `${name}: ${JSON.stringify(record[name])}\n`;
  }).join("");
};

/** The definition of a column that a database fills in by itself. */
export function hashColumn(Model, engine) {
  const { asJSON, newLine, storage } = guides[engine.name];
  const fields = hashedFields(Model).map(function write([ name, facts ]) {
    const value = asJSON(engine.quote(name), facts);
    return `'${name}: ' || coalesce(${value}, 'null') || ${newLine}`;
  });
  return `"hash" text generated always as (\n    hash_text(\n      ` +
    `${fields.join(" ||\n      ")}\n    )\n  ) ${storage}`;
};

const guides = {
  Postgres: {
    storage: "stored",
    newLine: "chr(10)",
    asJSON(column, { type, digits, uuid }) {
      if (type === "date") return `'"' || ${isoDate(column)} || '"'`;
      if (type === "number") return `trim_scale(${column}::numeric)::text`;
      if (type === "boolean") return `${column}::text`;
      if (digits || uuid) return `'"' || ${column}::text || '"'`;
      return `json_text(${column}::text)`;
    },
  },
  SQLite: {
    storage: "virtual",
    newLine: "char(10)",
    asJSON(column, { type, decimalPlaces, digits }) {
      if (type === "number" && decimalPlaces > 0) {
        // Without the check for null, printf() writes null as 0.
        const fixed = `printf('%.${decimalPlaces}f', ${column})`;
        return `case when ${column} is not null ` +
          `then rtrim(rtrim(${fixed}, '0'), '.') end`;
      }
      if (type === "number") return `cast(${column} as text)`;
      if (type === "boolean") {
        return `case ${column} when 1 then 'true' when 0 then 'false' end`;
      }
      if (digits) return `'"' || ${column} || '"'`;
      return `json_quote(${column})`;
    },
  },
};

function isoDate(column) {
  const [ year, month, day ] = ["year", "month", "day"].map((part) => {
    return `extract(${part} from ${column})::integer::text`;
  });
  return `lpad(${year}, 4, '0') || '-' || lpad(${month}, 2, '0') || '-' || ` +
    `lpad(${day}, 2, '0')`;
}

// Postgres already does both of these, and won't use them in a column until
// it's told that the same text always gives the same result.
export const postgresFunctions = `
create function hash_text(value text) returns text
language sql immutable strict parallel safe
return encode(sha256(convert_to(value, 'UTF8')), 'hex');

create function json_text(value text) returns text
language sql immutable strict parallel safe
return to_json(value)::text;
`;

function hashedFields(Model) {
  const { fields } = Model.describe();
  return Object.entries(fields)
    .filter(([ , { identifier, outputOnly, inputOnly }]) => {
      return !identifier && !outputOnly && !inputOnly;
    })
    .map(function requireExact([ name, facts ]) {
      const { type, decimalPlaces = Infinity } = facts;
      if (type === "number" && decimalPlaces > MOST_DECIMAL_PLACES) {
        throw new TypeError(
          `${name}: say how many decimal places it has, up to ` +
          `${MOST_DECIMAL_PLACES}.`,
        );
      }
      if (type === "number" && decimalPlaces > 0) requireFewDigits(name, facts);
      return [name, facts];
    })
    .sort(([ a ], [ b ]) => a < b ? -1 : 1);
}

function requireFewDigits(name, facts) {
  const { greaterThan, minimum = greaterThan, maximum, decimalPlaces } = facts;
  const largest = Math.max(Math.abs(minimum), Math.abs(maximum));
  const digits = String(Math.trunc(largest)).length + decimalPlaces;
  if (Number.isFinite(largest) && digits <= MOST_DIGITS) return;
  throw new TypeError(
    `${name}: give it a min() and a max() that leave it at most ` +
    `${MOST_DIGITS} digits.`,
  );
}
