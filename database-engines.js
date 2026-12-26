// What's different about each database engine

export const postgres = {
  name: "Postgres",
  quote: (name) => `"${name}"`,
  literal,
  identifier: "bigint generated always as identity",
  primaryKey: "primary key",
  length: "char_length",
  tableOptions: "",
  types: {
    text: varchar,
    digits: () => "bigint",
    date: () => "date",
    boolean: () => "boolean",
    number: exactNumber,
  },
  moreConditions: () => [],
  undoesFailedMigration: true,
};

export const mysql = {
  name: "MySQL",
  quote: (name) => `\`${name}\``,
  literal: (value) => literal(value).replaceAll("\\", "\\\\"),
  identifier: "bigint not null auto_increment",
  primaryKey: "primary key",
  length: "char_length",
  tableOptions: "",
  types: postgres.types,
  moreConditions: () => [],
  
  // It saves each change to a table right away, even inside a transaction.
  undoesFailedMigration: false,
};

/**
 * SQLite has no dates, no exact decimals, and no limit on the length of text,
 * so its checks do that work.
 */
export const sqlite = {
  name: "SQLite",
  quote: postgres.quote,
  literal,
  identifier: "integer",
  
  // Without the last word, it would give a deleted row's ID to a new one.
  primaryKey: "primary key autoincrement",
  length: "length",
  tableOptions: " strict",
  types: {
    text: () => "text",
    digits: () => "integer",
    date: () => "text",
    boolean: () => "integer",
    number: ({ decimalPlaces }) => decimalPlaces === 0 ? "integer" : "real",
  },
  moreConditions(name, { type, maxLength, decimalPlaces }) {
    const conditions = [];
    if (maxLength) conditions.push(`length(${name}) <= ${maxLength}`);
    if (type === "date") conditions.push(`date(${name}) = ${name}`);
    if (type === "boolean") conditions.push(`${name} in (0, 1)`);
    if (decimalPlaces) {
      conditions.push(`round(${name}, ${decimalPlaces}) = ${name}`);
    }
    return conditions;
  },
  undoesFailedMigration: true,
};

function varchar({ maxLength }) {
  return maxLength ? `varchar(${maxLength})` : "text";
}

function exactNumber({ maximum, decimalPlaces }) {
  if (decimalPlaces === 0) return "bigint";
  if (decimalPlaces === undefined || maximum === undefined) {
    return "double precision";
  }
  const wholeDigits = String(Math.trunc(maximum)).length;
  return `numeric(${wholeDigits + decimalPlaces}, ${decimalPlaces})`;
}

function literal(value) {
  return typeof value === "string" ?
    `'${value.replaceAll("'", "''")}'` :
    String(value);
}
