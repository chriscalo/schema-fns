// Turns models into tables. A model doesn't know that this file exists.

import { mysql, postgres, sqlite } from "./database-engines.js";

export { mysql, postgres, sqlite };

/**
 * The tables that a set of models needs, as plain data. It can be saved as
 * JSON, and compared later to see what changed.
 */
export function describeTables(models) {
  return Object.fromEntries(Object.entries(models).map(([ name, model ]) => {
    const { fields, rules } = model.describe();
    const columns = Object.entries(fields).map(([ fieldName, field ]) => {
      const facts = (field.digits || field.uuid ? idFacts : columnFacts)
        .filter((fact) => field[fact] !== undefined);
      return [
        fieldName,
        Object.fromEntries(facts.map((fact) => [fact, field[fact]])),
      ];
    });
    return [name, { columns: Object.fromEntries(columns), rules }];
  }));
};

// The rest is about who can send a field, which a table has no say in.
const columnFacts = [
  "type", "identifier", "optional", "default", "minLength", "maxLength",
  "minimum", "greaterThan", "maximum", "decimalPlaces", "values",
];

// A database has its own kind of column for these, so no other limit applies.
const idFacts = [
  "type", "digits", "uuid", "identifier", "optional", "default",
];

/**
 * Turns a row from a database into what the model expects. Databases disagree
 * about how to return the same value: one gives 5000, and another "5000.00".
 */
export function fromDatabase(model, row) {
  const { fields } = model.describe();
  return Object.fromEntries(Object.entries(row).map(([ name, value ]) => {
    return [name, fromColumn(name, fields[name], value)];
  }));
};

function fromColumn(name, field, value) {
  if (!field || value === null) return value;
  if (field.digits) return String(requireExact(name, value));
  if (field.type === "number") {
    const number = Number(value);
    return field.decimalPlaces === 0 ? requireExact(name, number) : number;
  }
  if (field.type === "boolean") return Boolean(value);
  return value;
}

// Past this size, a database driver may have already rounded the number.
function requireExact(name, value) {
  const isTooBig =
    typeof value === "number" && Math.abs(value) > Number.MAX_SAFE_INTEGER;
  if (isTooBig) {
    throw new RangeError(
      `${name} is too big to be exact as a number. If it's an ID, set the ` +
      "database driver to return big numbers as text.",
    );
  }
  return value;
}

export function createTables(models, engine) {
  return Object.entries(describeTables(models))
    .map(([ name, table ]) => createTable(name, table, engine))
    .join("\n\n");
};

export function createTable(name, table, engine, writtenName = name) {
  const { quote } = engine;
  const columns = Object.entries(table.columns).map(([ column, facts ]) => {
    return `${quote(column)} ${columnDefinition(column, facts, engine)}`;
  });
  const checks = tableChecks(name, table, engine).map(addCheck);
  const lines = [...columns, ...checks].map((line) => `  ${line}`);
  return [
    `create table ${quote(writtenName)} (`,
    lines.join(",\n"),
    `)${engine.tableOptions};`,
  ].join("\n");
  
  function addCheck(check) {
    return checkDefinition(check, engine);
  }
};

export function columnDefinition(name, column, engine) {
  if (column.identifier) {
    const primaryKey = column.digits ? engine.countedKey : "primary key";
    return `${identifierType(name, column, engine)} ${primaryKey}`;
  }
  const parts = [
    columnType(name, column, engine),
    column.optional ? "null" : "not null",
  ];
  if (column.default !== undefined) {
    parts.push(`default ${engine.defaultValue(column)}`);
  }
  return parts.join(" ");
};

/** A database counts up an ID made of digits. The app makes any other kind. */
export function identifierType(name, column, engine) {
  return column.digits ?
    engine.countedUp :
    `${columnType(name, column, engine)} not null`;
};

export function columnType(name, column, engine) {
  const makeType = engine.types[kindOfColumn(column)];
  if (!makeType) {
    throw new TypeError(`${name}: no column can hold a ${column.type}.`);
  }
  return makeType(column);
};

export function kindOfColumn({ digits, uuid, type }) {
  if (digits) return "digits";
  if (uuid) return "uuid";
  return type;
};

export function checkDefinition({ name, condition }, { quote }) {
  return `constraint ${quote(name)} check (${condition})`;
};

/**
 * Every check has a name, made the same way each time, so that a migration
 * can find it again.
 */
export function tableChecks(tableName, { columns, rules }, engine) {
  const { quote } = engine;
  const columnChecks = Object.entries(columns).flatMap(([ name, column ]) => {
    const condition = columnCondition(quote(name), column, engine);
    return condition ? [{ name: `${tableName}_${name}_check`, condition }] : [];
  });
  const ruleChecks = Object.entries(rules).map(([ name, rule ]) => {
    const { first, operator, second } = rule;
    return {
      name: `${tableName}_${name}`,
      condition: `${quote(first)} ${operator} ${quote(second)}`,
    };
  });
  
  const checks = [...columnChecks, ...ruleChecks];
  const tooLong = checks.find(({ name }) => name.length > longestName);
  if (tooLong) {
    throw new TypeError(`${tooLong.name} is too long to name a check.`);
  }
  return checks;
};

// Postgres cuts off a longer name without saying so.
const longestName = 63;

function columnCondition(name, column, engine) {
  if (column.digits) return column.identifier ? null : `${name} > 0`;
  if (column.uuid) return engine.uuidCondition(name);
  const { type, minLength = 0, minimum, greaterThan, maximum, values } = column;
  const conditions = [];
  if (type === "text" && minLength > 0) {
    const isLongEnough = `${engine.length}(${name}) >= ${minLength}`;
    conditions.push(
      column.default === "" ?
        `(${name} = '' or ${isLongEnough})` :
        isLongEnough,
    );
  }
  if (minimum !== undefined) conditions.push(`${name} >= ${minimum}`);
  if (greaterThan !== undefined) conditions.push(`${name} > ${greaterThan}`);
  if (maximum !== undefined) conditions.push(`${name} <= ${maximum}`);
  if (values) {
    conditions.push(`${name} in (${values.map(engine.literal).join(", ")})`);
  }
  conditions.push(...engine.moreConditions(name, column));
  return conditions.join(" and ") || null;
}
