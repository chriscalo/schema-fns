// Compares two sets of tables and writes the SQL that turns one into the
// other. When the models alone can't say what to do with the data that's
// already there, it stops and says what it needs to be told.

import {
  checkDefinition, columnDefinition, columnType, createTable, identifierType,
  kindOfColumn, tableChecks,
} from "./tables.js";

/**
 * Takes the tables before and after, from describeTables(), and what the
 * models can't say:
 * 
 *     renamed: { "Goal.notes": "description" },
 *     deleted: ["Goal.color"],
 *     fill: { "Goal.priority": 3 },
 */
export function planMigration({
  before, after, engine, renamed = {}, deleted = [], fill = {},
}) {
  const answers = { renamed, deleted, fill };
  const questions = findQuestions(before, after, answers);
  if (questions.length > 0) throw new UndecidedError(questions);
  
  const apply = writeMigration(before, after, answers, engine);
  if (!apply.sql) return null;
  const undo = { renamed: reverse(renamed), deleted: [], fill: {} };
  const unapply = canBringBack(before, after, undo) ?
    writeMigration(after, before, undo, engine) :
    { sql: null, rowsToFix: null };
  return {
    apply: apply.sql,
    rowsToFixBeforeApply: apply.rowsToFix,
    unapply: unapply.sql && [
      ...deleted.map((name) => `-- This can't bring back what ${name} held.`),
      unapply.sql,
    ].join("\n"),
    rowsToFixBeforeUnapply: unapply.rowsToFix,
  };
};

/**
 * Fills a field from another one in the same row:
 * 
 *     fromField("targetAmount", (amount) => `round(${amount} / 12, 2)`)
 */
export function fromField(name, calculate) {
  return new FromField(name, calculate);
};

class FromField {
  constructor(name, calculate) {
    Object.assign(this, { name, calculate });
  }
}

export class UndecidedError extends Error {
  name = "UndecidedError";
  
  constructor(questions) {
    super(questions.join("\n"));
    this.questions = questions;
  }
};


// What the models can't say

function findQuestions(before, after, answers) {
  const { renamed, deleted, fill } = answers;
  const questions = findMistakes(before, after, answers);
  if (questions.length > 0) return questions;
  
  const tables = matchNames(before, after, tableRenames(renamed));
  for (const name of tables.removed) {
    if (deleted.includes(name)) continue;
    questions.push(askAboutRemoved(name, name, tables.added));
  }
  
  for (const { from, to } of tables.kept) {
    const oldColumns = before[from].columns;
    const newColumns = after[to].columns;
    const columns = matchNames(
      oldColumns, newColumns, columnRenames(from, renamed),
    );
    const undecided = columns.removed
      .filter((name) => !deleted.includes(`${from}.${name}`));
    for (const name of undecided) {
      const { type } = oldColumns[name];
      const candidates = columns.added
        .filter((newName) => newColumns[newName].type === type);
      questions.push(askAboutRemoved(`${from}.${name}`, name, candidates));
    }
    // A field that's new may turn out to be one that was renamed.
    if (undecided.length > 0) continue;
    
    const mayBeEmpty = [
      ...columns.added.filter((name) => {
        return newColumns[name].default === undefined;
      }),
      ...columns.kept
        .filter((column) => oldColumns[column.from].optional)
        .map((column) => column.to),
    ];
    for (const name of mayBeEmpty) {
      const label = `${to}.${name}`;
      if (newColumns[name].optional || label in fill) continue;
      questions.push(
        `${label} is required, and rows that are already saved may not have ` +
        `one. What should they get? fill: { "${label}": … }`,
      );
    }
    
    for (const column of columns.kept) {
      const oldType = kindOfColumn(oldColumns[column.from]);
      const newType = kindOfColumn(newColumns[column.to]);
      if (oldType === newType) continue;
      questions.push(
        `${to}.${column.to} changes from ${oldType} to ${newType}. Give ` +
        "the new one its own name, fill it from the old one, and delete the " +
        "old one.",
      );
    }
  }
  return questions;
}

function askAboutRemoved(label, name, candidates) {
  const remove = `deleted: ["${label}"]`;
  if (candidates.length === 0) {
    return `${label} is gone. Should its data be deleted? ${remove}`;
  }
  if (candidates.length === 1) {
    const [ newName ] = candidates;
    return (
      `${label} is gone, and ${newName} is new. Was ${name} renamed or ` +
      `deleted? renamed: { "${label}": "${newName}" } or ${remove}`
    );
  }
  return (
    `${label} is gone. Was it renamed to one of the new ones ` +
    `(${candidates.join(", ")}) or deleted? ` +
    `renamed: { "${label}": … } or ${remove}`
  );
}

// An answer about something that didn't change is probably misspelled.
function findMistakes(before, after, { renamed, deleted, fill }) {
  const mistakes = [];
  const oldNames = namesIn(before);
  const newNames = namesIn(after);
  const newTables = tableRenames(renamed);
  for (const [ from, to ] of Object.entries(renamed)) {
    const [ table, column ] = from.split(".");
    const newTable = newTables[table] ?? table;
    const target = column ? `${newTable}.${to}` : to;
    const taken = column ? `${table}.${to}` : to;
    if (!oldNames.has(from)) mistakes.push(`renamed: there was no ${from}.`);
    if (!newNames.has(target)) mistakes.push(`renamed: there's no ${target}.`);
    if (oldNames.has(taken)) {
      mistakes.push(`renamed: ${taken} was already there. Use two migrations.`);
    }
    if (newNames.has(column ? `${newTable}.${column}` : from)) {
      mistakes.push(`renamed: there's still a ${from}. Use two migrations.`);
    }
  }
  for (const name of deleted) {
    if (!oldNames.has(name)) mistakes.push(`deleted: there was no ${name}.`);
    if (newNames.has(name)) mistakes.push(`deleted: there's still a ${name}.`);
  }
  for (const [ name, value ] of Object.entries(fill)) {
    if (!name.includes(".") || !newNames.has(name)) {
      mistakes.push(`fill: there's no field ${name}.`);
    }
    if (value instanceof FromField) {
      const [ newTable ] = name.split(".");
      const table = reverse(newTables)[newTable] ?? newTable;
      if (!oldNames.has(`${table}.${value.name}`)) {
        mistakes.push(`fill: there was no ${table}.${value.name}.`);
      }
    }
  }
  return mistakes;
}

function namesIn(tables) {
  return new Set(Object.entries(tables).flatMap(([ table, { columns } ]) => {
    return [table, ...Object.keys(columns).map((name) => `${table}.${name}`)];
  }));
}


// The SQL

function writeMigration(before, after, answers, engine) {
  const tables = matchNames(before, after, tableRenames(answers.renamed));
  const changes = tables.kept.map(({ from, to }) => {
    return compareTables({
      oldName: from,
      newName: to,
      oldTable: before[from],
      newTable: after[to],
      answers,
      engine,
    });
  });
  const statements = [
    ...tables.added.map((name) => createTable(name, after[name], engine)),
    ...changes.flatMap(writeTableChange),
    ...tables.removed.map((name) => `drop table ${engine.quote(name)};`),
  ];
  const rowsToFix = changes.flatMap(writeRowsToFix);
  return {
    sql: statements.length > 0 ? wrap(statements, engine) : null,
    rowsToFix: rowsToFix.length > 0 ? rowsToFix.join("\n\n") : null,
  };
}

function wrap(statements, { undoesFailedMigration }) {
  if (undoesFailedMigration) {
    return ["begin;", ...statements, "commit;"].join("\n\n");
  }
  if (statements.length === 1) return statements[0];
  return [
    "-- If one of these fails, the ones before it stay.",
    ...statements,
  ].join("\n\n");
}

function compareTables({
  oldName, newName, oldTable, newTable, answers, engine,
}) {
  const columns = matchNames(
    oldTable.columns, newTable.columns, columnRenames(oldName, answers.renamed),
  );
  const oldChecks = tableChecks(oldName, oldTable, engine);
  const newChecks = tableChecks(newName, newTable, engine);
  return {
    oldName, newName, oldTable, newTable, columns, engine,
    fills: Object.entries(answers.fill)
      .map(([ label, value ]) => [...label.split("."), value])
      .filter(([ table ]) => table === newName)
      .map(([ table, name, value ]) => [name, value]),
    changed: columns.kept.filter(({ from, to }) => {
      const oldColumn = oldTable.columns[from];
      const newColumn = newTable.columns[to];
      return from !== to || !isSame(
        columnDefinition(from, oldColumn, engine),
        columnDefinition(to, newColumn, engine),
      );
    }),
    checksToDrop: oldChecks.filter((check) => !includes(newChecks, check)),
    checksToAdd: newChecks.filter((check) => !includes(oldChecks, check)),
  };
}

function writeTableChange(change) {
  const { oldName, newName, columns, changed, checksToDrop, checksToAdd } =
    change;
  const lists = [
    columns.added, columns.removed, changed, checksToDrop, checksToAdd,
  ];
  const isUnchanged =
    oldName === newName && lists.every((list) => list.length === 0);
  if (isUnchanged) return [];
  return writers[change.engine.name](change);
}

const writers = {
  Postgres: writeForPostgres,
  MySQL: writeForMySQL,
  SQLite: writeForSQLite,
};

function writeForPostgres(change) {
  const { oldName, newName, newTable, columns, changed, engine } = change;
  const { quote } = engine;
  const renames = changed.filter(({ from, to }) => from !== to);
  const table = quote(oldName);
  
  const makeRoom = [
    ...change.checksToDrop.map(({ name }) => `drop constraint ${quote(name)}`),
    ...columns.added.map((name) => `add column ${newColumn(change, name)}`),
  ];
  const finish = [
    ...columns.removed.map((name) => `drop column ${quote(name)}`),
    ...columns.added.filter((name) => isFilledIn(change, name))
      .map((name) => `alter column ${quote(name)} set not null`),
    ...changed.flatMap(changeColumn),
    ...change.checksToAdd.map((check) => {
      return `add ${checkDefinition(check, engine)}`;
    }),
  ];
  return [
    ...alterTable(table, makeRoom),
    ...writeFills(change),
    ...renames.map(({ from, to }) => {
      return `alter table ${table} rename column ${quote(from)} to ` +
        `${quote(to)};`;
    }),
    ...(oldName === newName ?
      [] :
      [`alter table ${table} rename to ${quote(newName)};`]),
    ...alterTable(quote(newName), finish),
  ];
  
  function changeColumn({ from, to }) {
    const oldColumn = change.oldTable.columns[from];
    const column = newTable.columns[to];
    if (column.identifier) return [];
    const alter = `alter column ${quote(to)}`;
    const type = columnType(to, column, engine);
    const oldType = columnType(from, oldColumn, engine);
    const changes = [];
    if (oldType !== type) {
      changes.push(`${alter} type ${type}`);
    }
    if (Boolean(oldColumn.optional) !== Boolean(column.optional)) {
      changes.push(`${alter} ${column.optional ? "drop" : "set"} not null`);
    }
    // Postgres keeps the default written as the old type, so it's set again.
    const isRewritten = nameOfType(oldType) !== nameOfType(type) &&
      column.default !== undefined;
    if (oldColumn.default !== column.default || isRewritten) {
      changes.push(
        column.default === undefined ?
          `${alter} drop default` :
          `${alter} set default ${engine.defaultValue(column)}`,
      );
    }
    return changes;
  }
}

// `varchar(20)` and `varchar(50)` are the same type, with different limits.
function nameOfType(type) {
  return type.split("(")[0];
}

function writeForMySQL(change) {
  const { oldName, newName, newTable, columns, changed, engine } = change;
  const { quote } = engine;
  const table = quote(oldName);
  const makeRoom = [
    ...change.checksToDrop.map(({ name }) => `drop check ${quote(name)}`),
    ...columns.added.map((name) => `add column ${newColumn(change, name)}`),
  ];
  const finish = [
    ...columns.removed.map((name) => `drop column ${quote(name)}`),
    ...columns.added.filter((name) => isFilledIn(change, name))
      .map((name) => changeColumn({ from: name, to: name })),
    ...changed.map(changeColumn),
    ...change.checksToAdd.map((check) => {
      return `add ${checkDefinition(check, engine)}`;
    }),
    ...(oldName === newName ? [] : [`rename to ${quote(newName)}`]),
  ];
  return [
    ...alterTable(table, makeRoom),
    ...writeFills(change),
    ...alterTable(table, finish),
  ];
  
  function changeColumn({ from, to }) {
    const column = newTable.columns[to];
    const definition = column.identifier ?
      identifierType(to, column, engine) :
      columnDefinition(to, column, engine);
    return from === to ?
      `modify column ${quote(to)} ${definition}` :
      `change column ${quote(from)} ${quote(to)} ${definition}`;
  }
}

// SQLite can't change a check or a column, so its documentation says to make
// a new table, copy every row to it, and put it in the old one's place.
function writeForSQLite(change) {
  const { oldName, newName, newTable, columns, fills, engine } = change;
  const { quote, literal } = engine;
  const temporaryName = `new_${newName}`;
  const copied = [
    ...columns.kept.map(({ from, to }) => {
      const fill = fills.find(([ name ]) => name === to);
      const value = quote(from);
      return [to, fill ? `coalesce(${value}, ${fillValue(fill)})` : value];
    }),
    ...fills.filter(([ name ]) => columns.added.includes(name))
      .map((fill) => [fill[0], fillValue(fill)]),
  ];
  return [
    createTable(newName, newTable, engine, temporaryName),
    [
      `insert into ${quote(temporaryName)}`,
      `  (${copied.map(([ name ]) => quote(name)).join(", ")})`,
      `select ${copied.map(([ name, value ]) => value).join(", ")}`,
      `from ${quote(oldName)};`,
    ].join("\n"),
    ...(isCountedUp(newTable) ?
      keepLastID(literal(oldName), literal(temporaryName)) :
      []),
    `drop table ${quote(oldName)};`,
    `alter table ${quote(temporaryName)} rename to ${quote(newName)};`,
  ];
  
  function fillValue([ name, value ]) {
    return value instanceof FromField ?
      value.calculate(quote(value.name)) :
      literal(value);
  }
}

function isCountedUp({ columns }) {
  return Object.values(columns).some((column) => {
    return column.identifier && column.digits;
  });
}

// SQLite remembers the last ID it gave out under the name of the table.
function keepLastID(oldName, newName) {
  return [
    `delete from sqlite_sequence where name = ${newName};`,
    `update sqlite_sequence set name = ${newName} where name = ${oldName};`,
  ];
}

// A column that's about to be filled in starts out empty.
function newColumn(change, name) {
  const { newTable, engine } = change;
  const column = isFilledIn(change, name) ?
    { ...newTable.columns[name], optional: true } :
    newTable.columns[name];
  return `${engine.quote(name)} ${columnDefinition(name, column, engine)}`;
}

function isFilledIn({ newTable, fills }, name) {
  const isFilled = fills.some(([ filledName ]) => filledName === name);
  return isFilled && !newTable.columns[name].optional;
}

function writeFills({ oldName, columns, fills, engine }) {
  const { quote, literal } = engine;
  return fills.map(([ newName, value ]) => {
    const kept = columns.kept.find(({ to }) => to === newName);
    const column = quote(kept?.from ?? newName);
    const written = value instanceof FromField ?
      value.calculate(quote(value.name)) :
      literal(value);
    const isNew = kept === undefined;
    return [
      `update ${quote(oldName)} set ${column} = ${written}`,
      isNew ? "" : `\nwhere ${column} is null`,
      ";",
    ].join("");
  });
}

function alterTable(table, changes) {
  if (changes.length === 0) return [];
  return [`alter table ${table}\n  ${changes.join(",\n  ")};`];
}


// Rows that the new tables would refuse, or would quietly round. This runs
// before a migration, which shouldn't start until it finds nothing.

function writeRowsToFix(change) {
  const { oldName, newName, oldTable, newTable, columns, engine } = change;
  const { quote, literal } = engine;
  const oldNames = Object.fromEntries(columns.kept.map(({ from, to }) => {
    return [to, from];
  }));
  const problems = [
    ...columns.kept.flatMap(findTightened),
    ...Object.entries(newTable.rules).flatMap(findNewRule),
  ];
  const [ identifier ] = Object.entries(oldTable.columns)
    .find(([ name, column ]) => column.identifier);
  return problems.map(([ problem, condition ]) => {
    return [
      `select ${literal(problem)} as problem, ${quote(identifier)} as id`,
      `from ${quote(oldName)}`,
      `where ${condition};`,
    ].join("\n");
  });
  
  function findTightened({ from, to }) {
    const oldColumn = oldTable.columns[from];
    const column = newTable.columns[to];
    const name = quote(from);
    const label = `${newName}.${to}`;
    const isFilled = change.fills.some(([ filled ]) => filled === to);
    const found = [];
    
    if (oldColumn.optional && !column.optional && !isFilled) {
      found.push([`${label} is empty`, `${name} is null`]);
    }
    for (const [ limit, describe ] of Object.entries(limits)) {
      if (!isTighter(limit, oldColumn[limit], column[limit])) continue;
      const [ problem, condition ] = describe(name, column[limit], engine);
      const isEmptyAllowed = limit === "minLength" && column.default === "";
      found.push([
        `${label} ${problem}`,
        isEmptyAllowed ? `${condition} and ${name} <> ''` : condition,
      ]);
    }
    return found;
  }
  
  function findNewRule([ ruleName, { first, operator, second } ]) {
    const from = { first: oldNames[first], second: oldNames[second] };
    if (!from.first || !from.second) return [];
    const isOldRule = Object.values(oldTable.rules).some((rule) => {
      return isSame(rule, { first: from.first, operator, second: from.second });
    });
    if (isOldRule) return [];
    const condition = `${quote(from.first)} ${operator} ${quote(from.second)}`;
    return [[`${newName} breaks ${ruleName}`, `not (${condition})`]];
  }
}

const limits = {
  minLength: (name, limit, { length }) => {
    return [`is shorter than ${limit}`, `${length}(${name}) < ${limit}`];
  },
  maxLength: (name, limit, { length }) => {
    return [`is longer than ${limit}`, `${length}(${name}) > ${limit}`];
  },
  minimum: (name, limit) => [`is less than ${limit}`, `${name} < ${limit}`],
  greaterThan: (name, limit) => {
    return [`isn't more than ${limit}`, `${name} <= ${limit}`];
  },
  maximum: (name, limit) => [`is more than ${limit}`, `${name} > ${limit}`],
  decimalPlaces: (name, limit) => {
    return [
      `has more than ${limit} decimal places`,
      `round(${name}, ${limit}) <> ${name}`,
    ];
  },
  values: (name, values, { literal }) => {
    const list = values.map(literal).join(", ");
    return ["isn't one of the choices", `${name} not in (${list})`];
  },
};

function isTighter(limit, oldValue, newValue) {
  if (newValue === undefined) return false;
  if (oldValue === undefined) return true;
  if (limit === "values") {
    return oldValue.some((value) => !newValue.includes(value));
  }
  const isLowerLimit = ["minLength", "minimum", "greaterThan"].includes(limit);
  return isLowerLimit ? newValue > oldValue : newValue < oldValue;
}


// Matching names from before with names from after

function matchNames(before, after, renamed) {
  const kept = Object.keys(before)
    .map((from) => ({ from, to: renamed[from] ?? from }))
    .filter(({ to }) => Object.hasOwn(after, to));
  const oldNames = new Set(kept.map(({ from }) => from));
  const newNames = new Set(kept.map(({ to }) => to));
  return {
    kept,
    removed: Object.keys(before).filter((name) => !oldNames.has(name)),
    added: Object.keys(after).filter((name) => !newNames.has(name)),
  };
}

function tableRenames(renamed) {
  return Object.fromEntries(
    Object.entries(renamed).filter(([ from ]) => !from.includes(".")),
  );
}

function columnRenames(table, renamed) {
  return Object.fromEntries(
    Object.entries(renamed)
      .map(([ from, to ]) => [...from.split("."), to])
      .filter((parts) => parts.length === 3 && parts[0] === table)
      .map(([ tableName, from, to ]) => [from, to]),
  );
}

function reverse(renamed) {
  const tables = tableRenames(renamed);
  return Object.fromEntries(Object.entries(renamed).map(([ from, to ]) => {
    const [ table, column ] = from.split(".");
    return column ? [`${tables[table] ?? table}.${to}`, column] : [to, from];
  }));
}

// A required field that was deleted has no value to come back with.
function canBringBack(before, after, { renamed }) {
  const tables = matchNames(after, before, tableRenames(renamed));
  if (tables.added.length > 0) return false;
  return tables.kept.every(({ from, to }) => {
    const { added } = matchNames(
      after[from].columns, before[to].columns, columnRenames(from, renamed),
    );
    return added.every((name) => before[to].columns[name].optional);
  });
}

function includes(checks, { name, condition }) {
  return checks.some((check) => isSame(check, { name, condition }));
}

function isSame(value, other) {
  return JSON.stringify(value) === JSON.stringify(other);
}
