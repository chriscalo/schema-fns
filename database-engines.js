// What's different about each database engine

export const postgres = {
  name: "Postgres",
  quote: (name) => `"${name}"`,
  literal,
  defaultValue: (column) => literal(column.default),
  countedUp: "bigint generated always as identity",
  countedKey: "primary key",
  length: "char_length",
  tableOptions: "",
  types: {
    text: varchar,
    digits: () => "bigint",
    uuid: () => "uuid",
    date: () => "date",
    boolean: () => "boolean",
    number: exactNumber,
  },
  uuidCondition: () => null,
  moreConditions: () => [],
  undoesFailedMigration: true,
};

export const mysql = {
  name: "MySQL",
  quote: (name) => `\`${name}\``,
  literal: (value) => literal(value).replaceAll("\\", "\\\\"),
  
  // It only takes a default for long text as a calculation, in parentheses.
  defaultValue({ type, maxLength, default: value }) {
    const written = mysql.literal(value);
    return type === "text" && !maxLength ? `(${written})` : written;
  },
  countedUp: "bigint not null auto_increment",
  countedKey: "primary key",
  length: "char_length",
  tableOptions: "",
  types: { ...postgres.types, uuid: () => "char(36)" },
  uuidCondition: (name) => `char_length(${name}) = 36`,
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
  defaultValue: (column) => literal(column.default),
  countedUp: "integer",
  
  // Without the last word, it would give a deleted row's ID to a new one.
  countedKey: "primary key autoincrement",
  length: "length",
  tableOptions: " strict",
  types: {
    text: () => "text",
    digits: () => "integer",
    uuid: () => "text",
    date: () => "text",
    boolean: () => "integer",
    number: ({ decimalPlaces }) => decimalPlaces === 0 ? "integer" : "real",
  },
  uuidCondition: (name) => `length(${name}) = 36`,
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
