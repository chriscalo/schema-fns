// Turns models into tables. A model doesn't know that this file exists.

import { mysql, postgres, sqlite } from "./database-engines.js";

export { mysql, postgres, sqlite };

/**
 * The tables that a set of models needs, as plain data. It can be saved as
 * JSON, and compared later to see what changed.
 */
export function describeTables(models) {
  return Object.fromEntries(Object.entries(models).map(([ name, model ]) => {
    const { fields, rules } = model.description;
    const columns = Object.entries(fields).map(([ fieldName, field ]) => {
      const facts = columnFacts.filter((fact) => field[fact] !== undefined);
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
    return `${engine.identifier} ${engine.primaryKey}`;
  }
  const parts = [
    columnType(name, column, engine),
    column.optional ? "null" : "not null",
  ];
  if (column.default !== undefined) {
    parts.push(`default ${engine.literal(column.default)}`);
  }
  return parts.join(" ");
};

export function columnType(name, column, engine) {
  const makeType = engine.types[column.type];
  if (!makeType) {
    throw new TypeError(`${name}: no column can hold a ${column.type}.`);
  }
  return makeType(column);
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
  if (column.identifier) return null;
  const { type, minLength = 1, minimum, greaterThan, maximum, values } = column;
  const conditions = [];
  if (type === "text" && !values) {
    conditions.push(`${engine.length}(${name}) >= ${Math.max(minLength, 1)}`);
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
