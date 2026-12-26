// Turns a model into a `create table` statement. The model doesn't know this
// file exists: everything here comes from its fields and rules.

export function createTable(tableName, model, dialect) {
  const { quote } = dialect;
  const fields = Object.values(model.fields);
  
  const lines = [
    ...fields.map((field) => `${quote(field.name)} ${column(field, dialect)}`),
    ...fields.flatMap((field) => fieldChecks(field, dialect)),
    ...model.rules.map((rule) => ruleCheck(rule, dialect)),
  ];
  return [
    ...fields.filter(isPartlyInApp).map(({ name }) => {
      return `-- ${name} has a check that only the app makes.`;
    }),
    `create table ${quote(tableName)} (\n  ${lines.join(",\n  ")}\n);`,
  ].join("\n");
};

export const postgres = {
  identity: "bigint generated always as identity primary key",
  quote: (name) => `"${name}"`,
};

export const mysql = {
  identity: "bigint not null auto_increment primary key",
  quote: (name) => `\`${name}\``,
};

// A check written as a plain function, or for a URL or email address, has no
// SQL to match it.
function isPartlyInApp({ custom, format }) {
  return Boolean(custom || format);
}

function column(field, dialect) {
  if (field.is("identifier")) return dialect.identity;
  const canBeEmpty = field.is("optional");
  const parts = [columnType(field), canBeEmpty ? "null" : "not null"];
  if (field.is("defaultsTo")) {
    parts.push(`default ${literal(field.defaultValue)}`);
  }
  return parts.join(" ");
}

function columnType({ name, type, maxLength, maximum, decimalPlaces }) {
  switch (type) {
    case "string":
      return maxLength ? `varchar(${maxLength})` : "text";
    case "date":
      return "date";
    case "boolean":
      return "boolean";
    case "number": {
      if (decimalPlaces === 0) return "bigint";
      if (decimalPlaces === undefined) return "double precision";
      const wholeDigits = String(Math.trunc(maximum)).length;
      return `numeric(${wholeDigits + decimalPlaces}, ${decimalPlaces})`;
    }
    default:
      throw new TypeError(`${name}: there's no column type for ${type}.`);
  }
}

function fieldChecks(field, { quote }) {
  if (field.is("identifier")) return [];
  const name = quote(field.name);
  const checks = [];
  if (field.type === "string") {
    const minLength = Math.max(field.minLength ?? 0, 1);
    checks.push(`char_length(${name}) >= ${minLength}`);
  }
  if (field.minimum !== undefined) checks.push(`${name} >= ${field.minimum}`);
  if (field.greaterThan !== undefined) {
    checks.push(`${name} > ${field.greaterThan}`);
  }
  if (field.maximum !== undefined) checks.push(`${name} <= ${field.maximum}`);
  if (field.values) {
    checks.push(`${name} in (${field.values.map(literal).join(", ")})`);
  }
  return checks.map((check) => `check (${check})`);
}

function ruleCheck({ name, first, operator, second }, { quote }) {
  return [
    `constraint ${quote(name)}`,
    `check (${quote(first)} ${operator} ${quote(second)})`,
  ].join(" ");
}

function literal(value) {
  return typeof value === "string" ?
    `'${value.replaceAll("'", "''")}'` :
    String(value);
}
