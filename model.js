import {
  Validator, ValidationError, RequiredError, WrongTypeValidationError,
  schema, key, type, string, number, oneOf,
} from "./schema.js";


/**
 * Describes one kind of thing, such as a goal: its fields, what a caller can do
 * with each one, and the rules between them. Every schema for that kind of
 * thing comes from its model.
 */
export function model(...args) {
  const parts = args.flat();
  const [ first ] = parts;
  if (isPlainObject(first)) return modelFromObject(first);
  return new ModelDefinition(
    parts.filter(isKey).map(toEntry),
    parts.filter((part) => !isKey(part)).map(unnamed),
  );
};

function modelFromObject({ fields = {}, rules = {}, ...others }) {
  const [ unknown ] = Object.keys(others);
  if (unknown) {
    throw new TypeError(`A model has fields and rules, not ${unknown}.`);
  }
  return new ModelDefinition(Object.entries(fields), Object.entries(rules));
}

/**
 * Fields that several models share. Returns a function that a model calls with
 * the names of the ones it uses, so that every field shows in the model:
 * 
 *     const personFields = sharedFields(
 *       required("name", string.maxLength(100)),
 *       required("email", string.email()),
 *     );
 * 
 *     model(identifier("id"), personFields("name", optional("email")));
 * 
 * `optional("email")` is the shared field with one thing changed.
 */
export function sharedFields(...definitions) {
  const shared = new Map(definitions.map(toEntry));
  
  return function useFields(...uses) {
    return uses.map(function useField(use) {
      const [ name, change ] = isKey(use) ? toEntry(use) : [use];
      if (!shared.has(name)) {
        const names = Array.from(shared.keys()).join(", ");
        throw new TypeError(
          `${name} isn't a shared field. These are: ${names}`,
        );
      }
      const check = shared.get(name);
      return key(name, change ? withChange(check, change) : check);
    });
  };
};

// The change says what kind of field it is, and can add more checks.
function withChange(check, change) {
  const facts = check.facts.filter(({ label }) => !kinds.includes(label));
  return schema(check, change).withFacts(...facts, ...change.facts);
}

/** The same thing as `model()`, written as a class. */
export class Model {
  static get fields() {
    return definitionOf(this).fields;
  }
  
  static get rules() {
    return definitionOf(this).rules;
  }
  
  static fieldsFor(operation) {
    return definitionOf(this).fieldsFor(operation);
  }
  
  static schemaFor(operation) {
    return definitionOf(this).schemaFor(operation);
  }
  
  static create(input) {
    return definitionOf(this).create(input);
  }
  
  static update(record, input) {
    return definitionOf(this).update(record, input);
  }
  
  static patch(record, changes) {
    return definitionOf(this).patch(record, changes);
  }
  
  static isSameEntity(record, other) {
    return definitionOf(this).isSameEntity(record, other);
  }
  
  static isSameRecord(record, other) {
    return definitionOf(this).isSameRecord(record, other);
  }
};


// Labels, from Google's AIP-203. Each says what a caller can do with a field.
// Every field is one of these: identifier(), required(), optional(), or
// outputOnly(). In a model written as functions, the name comes first, as in
// `outputOnly("createdOn", string.isoDate())`.

/** The server chooses it, and it never changes. A whole number by default. */
export function identifier(...checks) {
  const [ first, ...rest ] = checks;
  if (typeof first === "string") return key(first, identifier(...rest));
  
  const hasChecks = checks.length > 0;
  const defaultChecks = [
    number.integer(),
    number.positive(),
    number.max(Number.MAX_SAFE_INTEGER),
  ];
  return labeled("identifier", hasChecks ? checks : defaultChecks);
};

/** The caller sees it, but can't set it. */
export function outputOnly(...checks) {
  const [ first, ...rest ] = checks;
  if (typeof first === "string") return key(first, outputOnly(...rest));
  return labeled("outputOnly", checks);
};

/** Added to a field that can be set in a create, and never changed later. */
export function immutable() {
  return labeled("immutable", []);
};

/** Added to a field that can be sent and never comes back, like a password. */
export function inputOnly() {
  return labeled("inputOnly", []);
};

/** Added to an optional field that gets this value when it's left out. */
export function defaultsTo(defaultValue) {
  return labeled("defaultsTo", [], { defaultValue });
};

function labeled(label, checks, details = {}) {
  const LabeledSchema = schema(...checks);
  return LabeledSchema.withFacts({ label, ...details }, ...LabeledSchema.facts);
}


// The same fields, as classes. An app can extend one to make its own.

export class Field extends Validator {
  constructor(options = {}, ...checks) {
    const {
      identifier: isIdentifier = false,
      outputOnly: isOutputOnly = false,
      optional: isOptional = false,
      immutable: isImmutable = false,
      inputOnly: isInputOnly = false,
      default: defaultValue,
      ...others
    } = options;
    
    const [ unknown ] = Object.keys(others);
    if (unknown) throw new TypeError(`A field has no ${unknown} option.`);
    
    const hasDefault = defaultValue !== undefined;
    const labels = [];
    if (isIdentifier) labels.push({ label: "identifier" });
    if (isOutputOnly) labels.push({ label: "outputOnly" });
    if (isOptional || hasDefault) labels.push({ label: "optional" });
    if (labels.length === 0) labels.push({ label: "required" });
    if (isImmutable) labels.push({ label: "immutable" });
    if (isInputOnly) labels.push({ label: "inputOnly" });
    if (hasDefault) labels.push({ label: "defaultsTo", defaultValue });
    
    const FieldSchema = schema(...checks);
    super(function checkField(value) {
      const result = FieldSchema.validate(value);
      if (result.valid) return result.value;
      throw result.errors;
    });
    this.withFacts(...labels, ...FieldSchema.facts);
  }
};

export class IdentifierField extends Field {
  constructor(options = {}) {
    super(
      { identifier: true, ...options },
      number.integer(),
      number.positive(),
      number.max(Number.MAX_SAFE_INTEGER),
    );
  }
};

export class TextField extends Field {
  constructor({ minLength, maxLength, format, ...options } = {}) {
    const checks = [string()];
    if (minLength !== undefined) checks.push(string.minLength(minLength));
    if (maxLength !== undefined) checks.push(string.maxLength(maxLength));
    if (format === "url") checks.push(string.url());
    if (format === "email") checks.push(string.email());
    super(options, ...checks);
  }
};

export class NumberField extends Field {
  constructor(options = {}) {
    const {
      minimum, maximum, decimalPlaces, positive: isPositive = false, ...others
    } = options;
    const checks = [number.finite()];
    if (minimum !== undefined) checks.push(number.min(minimum));
    if (isPositive) checks.push(number.positive());
    if (maximum !== undefined) checks.push(number.max(maximum));
    if (decimalPlaces !== undefined) {
      checks.push(number.decimalPlaces(decimalPlaces));
    }
    super(others, ...checks);
  }
};

export class DateField extends Field {
  constructor(options = {}) {
    super(options, string.isoDate());
  }
};

export class BooleanField extends Field {
  constructor(options = {}) {
    super(options, type(Boolean));
  }
};

export class ChoiceField extends Field {
  constructor({ choices, ...options }) {
    super(options, oneOf(...choices));
  }
};


// Rules between two fields. Each is data, so that a form or a database can
// apply the same rule. A rule doesn't apply while either field is empty.

/** The second date has to be later than the first. */
export function datesInOrder(first, second) {
  return new DatesInOrder(first, second);
};

/** The second number has to be at least as large as the first. */
export function increasingOrEqual(first, second) {
  return new IncreasingOrEqual(first, second);
};

export class Rule {
  constructor(options) {
    Object.assign(this, options);
  }
  
  isMetBy(record) {
    const first = record[this.first];
    const second = record[this.second];
    if (isMissing(first) || isMissing(second)) return true;
    return this.operator === "<" ? first < second : first <= second;
  }
  
  toError() {
    return new RuleError({
      message: `${this.second} ${this.problem} ${this.first}`,
      path: [this.second],
      rule: this,
    });
  }
};

export class DatesInOrder extends Rule {
  constructor(first, second) {
    super({
      first,
      operator: "<",
      second,
      type: "date",
      problem: "must be after",
    });
  }
};

export class IncreasingOrEqual extends Rule {
  constructor(first, second) {
    super({
      first,
      operator: "<=",
      second,
      type: "number",
      problem: "must be at least",
    });
  }
};


export class UnexpectedFieldError extends ValidationError {
  name = "UnexpectedFieldError";
};

export class RuleError extends ValidationError {
  name = "RuleError";
};


const operations = ["create", "update", "patch", "output"];
const kinds = ["identifier", "required", "optional", "outputOnly"];

class ModelDefinition {
  #schemas = new Map();
  
  constructor(fieldEntries, ruleEntries) {
    rejectRepeats(fieldEntries.map(([ name ]) => name));
    
    this.fields = Object.freeze(Object.fromEntries(
      fieldEntries.map(([ name, check ]) => {
        return [name, new ModelField(name, check)];
      }),
    ));
    this.rules = Object.freeze(ruleEntries.map(([ name, rule ]) => {
      return resolveRule(name, rule, this.fields);
    }));
    
    const identifiers = Object.values(this.fields).filter(isIdentifier);
    if (identifiers.length !== 1) {
      throw new TypeError(
        `A model needs one identifier(), and this has ${identifiers.length}.`,
      );
    }
    this.identifier = identifiers[0].name;
  }
  
  /** The fields that can be sent in an operation, or that it returns. */
  fieldsFor(operation) {
    requireOperation(operation);
    return Object.values(this.fields).filter(function isAllowed(field) {
      return !field.reasonNotAllowedIn(operation);
    });
  }
  
  /** The schema for an operation's input, or for the "output" of them all. */
  schemaFor(operation) {
    requireOperation(operation);
    if (!this.#schemas.has(operation)) {
      this.#schemas.set(operation, new Validator((input) => {
        return checkInput(this, operation, input);
      }));
    }
    return this.#schemas.get(operation);
  }
  
  /** Checks the input for a new record, and fills in what was left out. */
  create(input) {
    return this.schemaFor("create").assert(input).value;
  }
  
  /** Returns a copy of the record with every editable field replaced. */
  update(record, input) {
    return this.#change("update", record, input);
  }
  
  /** Returns a copy of the record with only the given fields changed. */
  patch(record, changes) {
    return this.#change("patch", record, changes);
  }
  
  /** Whether two records are about the same thing. */
  isSameEntity(record, other) {
    const id = record?.[this.identifier];
    return !isMissing(id) && id === other?.[this.identifier];
  }
  
  /** Whether every field of two records is the same. */
  isSameRecord(record, other) {
    return Object.keys(this.fields).every(function isSame(name) {
      return isSameValue(record?.[name], other?.[name]);
    });
  }
  
  #change(operation, record, input) {
    const changes = this.schemaFor(operation).assert(input).value;
    if (!this.isSameEntity(record, changes)) {
      throw new TypeError(
        `The input to ${operation}() is for a different record.`,
      );
    }
    
    // What never comes back can still be on its way to being saved.
    const unseen = {};
    for (const { name } of Object.values(this.fields).filter(isInputOnly)) {
      if (Object.hasOwn(changes, name)) unseen[name] = changes[name];
      delete changes[name];
    }
    const changed = this.schemaFor("output").assert({ ...record, ...changes });
    return { ...changed.value, ...unseen };
  }
}


class ModelField {
  #check;
  
  constructor(name, check) {
    if (!(check instanceof Validator)) {
      throw new TypeError(`${name}: a field has to be made of checks.`);
    }
    
    const labels = check.facts.filter((fact) => "label" in fact);
    this.#check = check;
    this.name = name;
    this.labels = labels.map(({ label }) => label);
    Object.assign(this, summarize(name, check.facts));
    requireClearLabels(this);
    
    const byDefault = labels.find(({ label }) => label === "defaultsTo");
    if (byDefault) {
      check.assert(byDefault.defaultValue);
      this.defaultValue = byDefault.defaultValue;
    }
    Object.freeze(this);
  }
  
  is(label) {
    return this.labels.includes(label);
  }
  
  validate(value) {
    return this.#check.validate(value);
  }
  
  reasonNotAllowedIn(operation) {
    if (operation === "output") {
      return this.is("inputOnly") ? "never comes back" : null;
    }
    if (this.is("outputOnly")) return "is set by the server";
    if (operation === "create") {
      return this.is("identifier") ? "is set by the server" : null;
    }
    return this.is("immutable") ? "can't be changed" : null;
  }
}


function checkInput({ fields, rules }, operation, input) {
  if (!isPlainObject(input)) {
    throw new WrongTypeValidationError({
      message: "Value must be an object",
      details: { value: input },
    });
  }
  
  const errors = unexpectedFields(fields, operation, input);
  const record = {};
  
  for (const field of Object.values(fields)) {
    if (field.reasonNotAllowedIn(operation)) continue;
    const value = Object.hasOwn(input, field.name) ?
      input[field.name] :
      undefined;
    const result = checkField(field, operation, value);
    if (result.errors) {
      errors.push(...result.errors);
    } else if (result.value !== undefined) {
      record[field.name] = result.value;
    }
  }
  
  if (errors.length === 0 && operation === "patch") {
    requireChange(record);
  }
  
  // A field with an error isn't in the record, so its rules don't apply yet.
  for (const rule of rules) {
    if (!rule.isMetBy(record)) errors.push(rule.toError());
  }
  
  if (errors.length > 0) throw errors;
  return record;
}

function unexpectedFields(fields, operation, input) {
  return Object.keys(input).flatMap(function toErrors(name) {
    const reason = Object.hasOwn(fields, name) ?
      fields[name].reasonNotAllowedIn(operation) :
      "isn't a field";
    if (!reason) return [];
    return new UnexpectedFieldError({
      message: `${name} ${reason}`,
      path: [name],
    });
  });
}

function checkField(field, operation, value) {
  if (isMissing(value)) return checkMissing(field, operation, value);
  
  const result = field.validate(value);
  if (result.valid) return { value: result.value };
  for (const error of result.errors) {
    error.path = [field.name, ...error.path];
  }
  return { errors: result.errors };
}

// `undefined` as the result means the field stays out of the record.
function checkMissing(field, operation, value) {
  const isLeftOutOfPatch =
    operation === "patch" && value === undefined && !field.is("identifier");
  if (isLeftOutOfPatch) return { value: undefined };
  if (field.is("defaultsTo") && operation !== "output") {
    return { value: field.defaultValue };
  }
  if (field.is("optional") && !field.is("defaultsTo")) return { value: null };
  
  return {
    errors: [
      new RequiredError({
        message: `${field.name} is required`,
        path: [field.name],
      }),
    ],
  };
}

function requireChange(record) {
  const hasOnlyID = Object.keys(record).length === 1;
  if (hasOnlyID) {
    throw new ValidationError("A patch has to change at least one field");
  }
}


// Several checks can say something about the same thing, such as two maximums.
// The strictest one wins.
const strictest = {
  minLength: Math.max,
  minimum: Math.max,
  greaterThan: Math.max,
  maxLength: Math.min,
  maximum: Math.min,
  decimalPlaces: Math.min,
};

function summarize(name, facts) {
  const summary = {};
  const types = new Set(facts.flatMap(typesIn));
  if (types.size > 1) {
    const list = Array.from(types).join(" and ");
    throw new TypeError(`${name}: a value can't be both ${list}.`);
  }
  if (types.size === 1) [ summary.type ] = types;
  
  for (const fact of facts) {
    for (const [ key, value ] of Object.entries(fact)) {
      if (key === "values") {
        summary.values = (summary.values ?? value).filter((option) => {
          return value.includes(option);
        });
      } else if (key === "format") {
        if (value === "date") summary.type = "date";
        else summary.format = value;
      } else if (key === "custom") {
        summary.custom = true;
      } else if (key in strictest) {
        summary[key] = strictest[key](summary[key] ?? value, value);
      }
    }
  }
  return summary;
}

function typesIn({ type, values }) {
  if (values) return values.map((value) => typeof value);
  if (type === undefined) return [];
  return [typeof type === "function" ? type.name.toLowerCase() : type];
}

function requireClearLabels(field) {
  const fieldKinds = kinds.filter((label) => field.is(label));
  if (fieldKinds.length === 0) {
    throw new TypeError(oneLine`
      ${field.name}: say if it's an identifier(), required(), optional(), or
      outputOnly().
    `);
  }
  const canBeEmptyOutput = field.is("outputOnly") && field.is("optional");
  const isTwoKinds = fieldKinds.length === 2 && !canBeEmptyOutput;
  if (isTwoKinds || fieldKinds.length > 2) {
    const list = fieldKinds.map((kind) => `${kind}()`).join(" and ");
    throw new TypeError(`${field.name}: a field can't be both ${list}.`);
  }
  
  const isSetByCaller = !field.is("identifier") && !field.is("outputOnly");
  if (field.is("immutable") && !isSetByCaller) {
    throw new TypeError(
      `${field.name}: immutable() is only for a field that the caller sets.`,
    );
  }
  if (field.is("inputOnly") && !isSetByCaller) {
    throw new TypeError(
      `${field.name}: inputOnly() is only for a field that the caller sets.`,
    );
  }
  if (field.is("defaultsTo") && !field.is("optional")) {
    throw new TypeError(
      `${field.name}: defaultsTo() is only for an optional() field.`,
    );
  }
}

function oneLine(strings, ...values) {
  return String.raw({ raw: strings }, ...values).replace(/\s+/g, " ").trim();
}


function resolveRule(name, rule, fields) {
  if (!(rule instanceof Rule)) {
    throw new TypeError("A model is made of fields and rules between them.");
  }
  for (const fieldName of [rule.first, rule.second]) {
    if (!Object.hasOwn(fields, fieldName)) {
      throw new TypeError(`A rule names ${fieldName}, which isn't a field.`);
    }
    const { type } = fields[fieldName];
    if (type !== rule.type) {
      throw new TypeError(
        `A rule compares a ${rule.type}, but ${fieldName} is a ${type}.`,
      );
    }
  }
  const defaultName = `${rule.first}-${rule.second}`;
  return Object.freeze(new Rule({ ...rule, name: name ?? defaultName }));
}


const definitions = new WeakMap();

function definitionOf(ModelClass) {
  if (!definitions.has(ModelClass)) {
    definitions.set(ModelClass, defineFrom(new ModelClass()));
  }
  return definitions.get(ModelClass);
}

function defineFrom(instance) {
  const entries = Object.entries(instance);
  const ruleEntries = entries.filter(([ , part ]) => part instanceof Rule);
  const fieldEntries = entries.filter(([ , part ]) => !(part instanceof Rule));
  return new ModelDefinition(
    fieldEntries,
    ruleEntries.map(([ name, rule ]) => [name, withNames(rule, fieldEntries)]),
  );
}

// A rule in a class points at the fields themselves, as in `this.startDate`.
function withNames(rule, fieldEntries) {
  return new Rule({
    ...rule,
    first: nameOf(rule.first, fieldEntries),
    second: nameOf(rule.second, fieldEntries),
  });
}

function nameOf(check, fieldEntries) {
  const matches = fieldEntries.filter(([ , part ]) => part === check);
  if (matches.length !== 1) {
    throw new TypeError(
      matches.length === 0 ?
        "A rule uses a field that isn't in the class or comes after the rule." :
        "A rule uses a check that two fields share, so it's not clear which.",
    );
  }
  return matches[0][0];
}


function rejectRepeats(names) {
  const repeated = names.find((name, index) => names.indexOf(name) !== index);
  if (repeated) throw new TypeError(`${repeated} is in the model twice.`);
}

function requireOperation(operation) {
  if (!operations.includes(operation)) {
    throw new TypeError(
      `"${operation}" isn't one of: ${operations.join(", ")}`,
    );
  }
}

function isIdentifier(field) {
  return field.is("identifier");
}

function isInputOnly(field) {
  return field.is("inputOnly");
}

function isKey(part) {
  return part instanceof Validator && "key" in (part.facts[0] ?? {});
}

function toEntry(part) {
  const [{ key, check }] = part.facts;
  return [key, check];
}

function unnamed(rule) {
  return [undefined, rule];
}

// The same values that `optional()` lets through.
function isMissing(value) {
  return value === undefined || value === null || value === "";
}

function isPlainObject(value) {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Validator) &&
    !(value instanceof Rule)
  );
}

function isSameValue(value, other) {
  if (isMissing(value) || isMissing(other)) {
    return isMissing(value) && isMissing(other);
  }
  return value === other || JSON.stringify(value) === JSON.stringify(other);
}
