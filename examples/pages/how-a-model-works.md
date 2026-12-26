# How a model works

Copied from [`model.js`](/model.js).

## The `Model` class, and `model()`

```javascript
/**
 * One kind of thing, such as a goal. A subclass lists its fields and the rules
 * between them, and everything else comes from those: the schema for each
 * operation, the inputs in a form, and the table in a database.
 * 
 * An instance is one record. It can't be made from a record that's wrong, and
 * it can't be changed afterward. A change makes another one.
 */
export class Model {
  static fields = {};
  static rules = {};
  
  static get createSchema() {
    return definitionOf(this).schemaFor("create");
  }
  
  static get updateSchema() {
    return definitionOf(this).schemaFor("update");
  }
  
  static get patchSchema() {
    return definitionOf(this).schemaFor("patch");
  }
  
  /** For what an operation returns. Leaves no room for a password. */
  static get outputSchema() {
    return definitionOf(this).schemaFor("output");
  }
  
  /** The fields and rules as plain data, for a form or a table to read. */
  static get description() {
    return definitionOf(this).description;
  }
  
  /** The fields that can be sent in an operation, or that it returns. */
  static fieldsFor(operation) {
    return definitionOf(this).fieldsFor(operation);
  }
  
  constructor(record) {
    const recordSchema = definitionOf(new.target).schemaFor("record");
    Object.assign(this, recordSchema.assert(record).value);
    Object.freeze(this);
  }
  
  /** Returns a copy with every editable field replaced. */
  update(input) {
    return this.#change("update", input);
  }
  
  /** Returns a copy with only the given fields changed. */
  patch(changes) {
    return this.#change("patch", changes);
  }
  
  /** Whether two records are about the same thing. */
  isSameEntity(other) {
    const { identifier } = definitionOf(this.constructor);
    return this[identifier] === other?.[identifier];
  }
  
  /** Whether two records have the same value in every field. */
  isSameRecord(other) {
    const { fields } = this.constructor.description;
    return Object.keys(fields).every((name) => {
      return isSameValue(this[name], other?.[name]);
    });
  }
  
  /** Leaves out what never comes back, such as a password. */
  toJSON() {
    const names = this.constructor.fieldsFor("output");
    return Object.fromEntries(names.map((name) => [name, this[name]]));
  }
  
  #change(operation, input) {
    const { identifier, schemaFor } = definitionOf(this.constructor);
    const changes = schemaFor(operation).assert({
      [identifier]: this[identifier],
      ...input,
    }).value;
    if (!this.isSameEntity(changes)) {
      throw new TypeError(
        `The input to ${operation}() is for a different record.`,
      );
    }
    return new this.constructor({ ...this, ...changes });
  }
};

/**
 * Makes a model without writing a class. Takes an object with `fields` and
 * `rules`, or a list made with field() and rule().
 */
export function model(...parts) {
  const { fields, rules, ...others } = isPlainObject(parts[0]) ?
    { fields: {}, rules: {}, ...parts[0] } :
    collect(parts);
  const [ unknown ] = Object.keys(others);
  if (unknown) {
    throw new TypeError(`A model has fields and rules, not ${unknown}.`);
  }
  
  return class extends Model {
    static fields = fields;
    static rules = rules;
  };
};

export function field(name, ...checks) {
  return new Part("fields", name, schema(...checks));
};

export function rule(name, check) {
  return new Part("rules", name, check);
};

class Part {
  constructor(group, name, value) {
    Object.assign(this, { group, name, value });
  }
}

function collect(parts) {
  const model = { fields: {}, rules: {} };
  for (const part of parts) {
    if (!(part instanceof Part)) {
      throw new TypeError("A model is made of field() and rule().");
    }
    const { group, name, value } = part;
    if (Object.hasOwn(model[group], name)) {
      throw new TypeError(`${name} is in the model twice.`);
    }
    model[group][name] = value;
  }
  return model;
}
```

## The kinds of field

```javascript
// The kinds of field. Each takes any number of attributes and checks, as in
// `text(maxLength(1000), optional())`.

/**
 * Makes a kind of field out of others:
 * 
 *     const title = kind(text(), maxLength(191));
 */
export function kind(...checks) {
  return function makeField(...more) {
    return schema(...checks, ...more);
  };
};

export const text = kind(string());
export const wholeNumber = kind(number.integer());
export const decimal = kind(number.finite());
export const date = kind(string.isoDate());
export const boolean = kind(type(Boolean));
export const webAddress = kind(string.url());
export const emailAddress = kind(string.email());

/** The server chooses it, and it never changes. */
export const identifier = kind(
  attribute({ identifier: true }),
  number.integer(),
  number.positive(),
  number.max(Number.MAX_SAFE_INTEGER),
);

export function choice(values, ...more) {
  return schema(oneOf(...values), ...more);
};
```

## Attributes: what a caller can do with a field

```javascript
// Attributes, from Google's AIP-203. Each says what a caller can do with a
// field. Without one, a field is required.

export { optional };

/** The caller sees it, and can't set it. */
export function outputOnly() {
  return attribute({ outputOnly: true });
};

/** The caller sets it in a create, and can't change it later. */
export function immutable() {
  return attribute({ immutable: true });
};

/** The caller sends it, and never gets it back, like a password. */
export function inputOnly() {
  return attribute({ inputOnly: true });
};

/** The caller can leave it out, and gets this value. */
export function defaultsTo(value) {
  return attribute({ default: value });
};

function attribute(fact) {
  return schema().withFacts(fact);
}
```

## Checks

```javascript
// Checks, with short names for use in a model

export const { minLength, maxLength } = string;
export const { min, max, decimalPlaces } = number;

export function moreThan(limit) {
  return new Validator(function requireMore(value) {
    if (typeof value !== "number" || !(value > limit)) {
      throw new ValidationError({
        message: `Value must be more than ${limit}`,
        details: { value, limit },
      });
    }
  }).withFacts({ type: Number }, { greaterThan: limit });
};
```

## Field classes

```javascript
// The same kinds of field, as classes

/**
 * A field class lists its options, with a value for each. A subclass gives some
 * of them other values, and so does whoever makes a field:
 * 
 *     class TitleField extends TextField {
 *       maxLength = 191;
 *     }
 *     
 *     new TitleField({ optional: true });
 */
export class Field {
  identifier = false;
  optional = false;
  outputOnly = false;
  immutable = false;
  inputOnly = false;
  default = undefined;
  
  #options;
  
  constructor(options = {}) {
    this.#options = options;
  }
  
  /** Turns the options into checks. */
  checks() {
    return [];
  }
  
  /** For a subclass to throw a ValidationError when a value is wrong. */
  check(value) {}
  
  toSchema() {
    const unknown = Object.keys(this.#options).find((name) => !(name in this));
    if (unknown) {
      throw new TypeError(`${this.constructor.name} has no ${unknown} option.`);
    }
    
    const settings = { ...this, ...this.#options };
    const attributes = attributeNames
      .filter((name) => settings[name])
      .map((name) => attribute({ [name]: true }));
    if (settings.default !== undefined) {
      attributes.push(defaultsTo(settings.default));
    }
    const hasOwnCheck = this.check !== Field.prototype.check;
    const ownChecks = hasOwnCheck ?
      [new Validator((value) => void this.check(value))] :
      [];
    return schema(...this.checks(settings), ...ownChecks, ...attributes);
  }
};

const attributeNames = [
  "identifier", "optional", "outputOnly", "immutable", "inputOnly",
];

export class TextField extends Field {
  minLength = undefined;
  maxLength = undefined;
  
  checks(options) {
    return [string(), ...limits(options, { minLength, maxLength })];
  }
};

export class WebAddressField extends TextField {
  checks(options) {
    return [...super.checks(options), string.url()];
  }
};

export class EmailAddressField extends TextField {
  checks(options) {
    return [...super.checks(options), string.email()];
  }
};

export class NumberField extends Field {
  min = undefined;
  max = undefined;
  moreThan = undefined;
  decimalPlaces = undefined;
  
  checks(options) {
    return [
      number.finite(),
      ...limits(options, { min, max, moreThan, decimalPlaces }),
    ];
  }
};

export class IdentifierField extends NumberField {
  identifier = true;
  decimalPlaces = 0;
  moreThan = 0;
  max = Number.MAX_SAFE_INTEGER;
};

export class DateField extends Field {
  checks() {
    return [string.isoDate()];
  }
};

export class BooleanField extends Field {
  checks() {
    return [type(Boolean)];
  }
};

export class ChoiceField extends Field {
  choices = [];
  
  checks({ choices }) {
    return [oneOf(...choices)];
  }
};

function limits(options, checks) {
  return Object.entries(checks)
    .filter(([ name ]) => options[name] !== undefined)
    .map(([ name, check ]) => check(options[name]));
}
```

## Rules between two fields

```javascript
// Rules between two fields. A rule doesn't apply while either one is empty.

export class Rule {
  type = undefined;
  operator = undefined;
  problem = undefined;
  
  constructor(first, second) {
    this.first = first;
    this.second = second;
  }
  
  isMetBy(record) {
    const first = record[this.first];
    const second = record[this.second];
    if (isMissing(first) || isMissing(second)) return true;
    return comparisons[this.operator](first, second);
  }
  
  toError() {
    return new RuleError({
      message: `${this.second} ${this.problem} ${this.first}`,
      path: [this.second],
    });
  }
};

const comparisons = {
  "<": (first, second) => first < second,
  "<=": (first, second) => first <= second,
};

/** The second date has to be later than the first. */
export class DateOrderRule extends Rule {
  type = "date";
  operator = "<";
  problem = "must be after";
};

/** Compares two numbers: new ComparisonRule("low", "<=", "high"). */
export class ComparisonRule extends Rule {
  type = "number";
  
  constructor(first, operator, second) {
    super(first, second);
    if (!Object.hasOwn(comparisons, operator)) {
      throw new TypeError(`A comparison is < or <=, not ${operator}.`);
    }
    this.operator = operator;
    this.problem = operator === "<" ? "must be more than" : "must be at least";
  }
};

export function dateOrderRule(first, second) {
  return new DateOrderRule(first, second);
};

export function comparisonRule(first, operator, second) {
  return new ComparisonRule(first, operator, second);
};
```

## Errors

```javascript
export class UnexpectedFieldError extends ValidationError {
  name = "UnexpectedFieldError";
};

export class RuleError extends ValidationError {
  name = "RuleError";
};
```

## What a model's fields and rules turn into

```javascript
// What a model's fields and rules turn into, worked out once for each model

const definitions = new WeakMap();

function definitionOf(ModelClass) {
  if (!definitions.has(ModelClass)) {
    definitions.set(ModelClass, new Definition(ModelClass));
  }
  return definitions.get(ModelClass);
}

class Definition {
  #schemas = {};
  
  constructor(ModelClass) {
    const checks = Object.entries(ModelClass.fields).map(([ name, given ]) => {
      const check = given instanceof Field ? given.toSchema() : given;
      if (!(check instanceof Validator)) {
        throw new TypeError(`${name}: a field has to be a kind of field.`);
      }
      if (name in ModelClass.prototype) {
        throw new TypeError(`${name}: every model already has that name.`);
      }
      return [name, check];
    });
    this.checks = Object.fromEntries(checks);
    
    const fields = Object.fromEntries(checks.map(([ name, check ]) => {
      return [name, Object.freeze(describeField(name, check))];
    }));
    const rules = Object.entries(ModelClass.rules).map(([ name, given ]) => {
      return [name, Object.freeze(describeRule(name, given, fields))];
    });
    this.rules = Object.values(ModelClass.rules);
    this.description = Object.freeze({
      fields: Object.freeze(fields),
      rules: Object.freeze(Object.fromEntries(rules)),
    });
    
    const identifiers = Object.keys(fields)
      .filter((name) => fields[name].identifier);
    if (identifiers.length !== 1) {
      throw new TypeError(
        `A model needs one identifier, and this has ${identifiers.length}.`,
      );
    }
    this.identifier = identifiers[0];
    this.schemaFor = this.schemaFor.bind(this);
  }
  
  fieldsFor(operation) {
    const { fields } = this.description;
    return Object.keys(fields).filter(function isAllowed(name) {
      return !reasonNotAllowed(fields[name], operation);
    });
  }
  
  schemaFor(operation) {
    this.#schemas[operation] ??= new Validator((input) => {
      return checkInput(this, operation, input);
    });
    return this.#schemas[operation];
  }
}
```

## Checking the input to an operation

```javascript
function checkInput({ checks, rules, description }, operation, input) {
  if (!isPlainObject(input)) {
    throw new WrongTypeValidationError({
      message: "Value must be an object",
      details: { value: input },
    });
  }
  
  const { fields } = description;
  const errors = unexpectedFields(fields, operation, input);
  const record = {};
  
  for (const [ name, field ] of Object.entries(fields)) {
    if (reasonNotAllowed(field, operation)) continue;
    const value = Object.hasOwn(input, name) ? input[name] : undefined;
    const result = isMissing(value) ?
      checkMissing(name, field, operation, value) :
      checkValue(name, checks[name], value);
    if (result.errors) {
      errors.push(...result.errors);
    } else if (result.value !== undefined) {
      record[name] = result.value;
    }
  }
  
  const isEmptyPatch =
    operation === "patch" && Object.keys(record).length === 1;
  if (isEmptyPatch && errors.length === 0) {
    errors.push(
      new ValidationError("A patch has to change at least one field"),
    );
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
      reasonNotAllowed(fields[name], operation) :
      "isn't a field";
    if (!reason) return [];
    return new UnexpectedFieldError({
      message: `${name} ${reason}`,
      path: [name],
    });
  });
}

function reasonNotAllowed(field, operation) {
  if (operation === "record") return null;
  if (operation === "output") {
    return field.inputOnly ? "never comes back" : null;
  }
  if (field.outputOnly) return "is set by the server";
  if (operation === "create") {
    return field.identifier ? "is set by the server" : null;
  }
  return field.immutable ? "can't be changed" : null;
}

function checkValue(name, check, value) {
  const result = check.validate(value);
  if (result.valid) return { value: result.value };
  for (const error of result.errors) {
    error.path = [name, ...error.path];
  }
  return { errors: result.errors };
}

// `undefined` as the result means the field stays out of the record.
function checkMissing(name, field, operation, value) {
  const isLeftOutOfPatch =
    operation === "patch" && value === undefined && !field.identifier;
  const isUnseen = operation === "record" && field.inputOnly;
  if (isLeftOutOfPatch || isUnseen) return { value: undefined };
  
  const isInput = operation !== "output" && operation !== "record";
  if (field.default !== undefined && isInput) return { value: field.default };
  if (field.default === undefined && field.optional) return { value: null };
  
  return {
    errors: [
      new RequiredError({ message: `${name} is required`, path: [name] }),
    ],
  };
}
```

## Describing a field and a rule as plain data

```javascript
// Turns what a field's checks say about it into one plain description. When
// several checks set the same limit, the strictest one wins.

const strictest = {
  minLength: Math.max,
  minimum: Math.max,
  greaterThan: Math.max,
  maxLength: Math.min,
  maximum: Math.min,
  decimalPlaces: Math.min,
};

function describeField(name, check) {
  const description = { type: typeOf(name, check.facts) };
  
  for (const fact of check.facts) {
    for (const [ key, value ] of Object.entries(fact)) {
      if (key in strictest) {
        description[key] = strictest[key](description[key] ?? value, value);
      } else if (key === "values") {
        description.values = (description.values ?? value)
          .filter((option) => value.includes(option));
      } else if (key === "label") {
        if (value === "optional") description.optional = true;
      } else if (key === "format") {
        if (value !== "date") description.format = value;
      } else if (key !== "type") {
        description[key] = value;
      }
    }
  }
  
  requireSensible(name, description);
  if (description.default !== undefined) check.assert(description.default);
  return description;
}

function typeOf(name, facts) {
  const types = new Set(facts.flatMap(function typesIn({ type, values }) {
    if (values) return values.map((value) => typeof value);
    if (type === undefined) return [];
    return [typeof type === "function" ? type.name.toLowerCase() : type];
  }));
  if (types.size !== 1) {
    const list = Array.from(types).join(" and ");
    throw new TypeError(
      types.size === 0 ?
        `${name}: a field needs a kind, such as text().` :
        `${name}: a value can't be both ${list}.`,
    );
  }
  
  const [ type ] = types;
  if (facts.some(({ format }) => format === "date")) return "date";
  return type === "string" ? "text" : type;
}

function requireSensible(name, field) {
  const isSetByCaller = !field.identifier && !field.outputOnly;
  const isWrong = {
    immutable: field.immutable && !isSetByCaller,
    inputOnly: field.inputOnly && !isSetByCaller,
    default: field.default !== undefined && !isSetByCaller,
  };
  const attribute = Object.keys(isWrong).find((key) => isWrong[key]);
  if (attribute) {
    throw new TypeError(
      `${name}: ${attribute} is only for a field that the caller sets.`,
    );
  }
}

function describeRule(name, rule, fields) {
  if (!(rule instanceof Rule)) {
    throw new TypeError(`${name}: a rule has to be a kind of rule.`);
  }
  for (const fieldName of [rule.first, rule.second]) {
    if (!Object.hasOwn(fields, fieldName)) {
      throw new TypeError(`${name}: ${fieldName} isn't a field.`);
    }
    const { type } = fields[fieldName];
    if (type !== rule.type) {
      throw new TypeError(
        `${name}: compares a ${rule.type}, but ${fieldName} is a ${type}.`,
      );
    }
  }
  const { first, operator, second } = rule;
  return { first, operator, second };
}
```

## Small helpers

```javascript
// The same values that optional() lets through
function isMissing(value) {
  return value === undefined || value === null || value === "";
}

function isPlainObject(value) {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Part)
  );
}

function isSameValue(value, other) {
  if (isMissing(value) || isMissing(other)) {
    return isMissing(value) && isMissing(other);
  }
  return value === other || JSON.stringify(value) === JSON.stringify(other);
}
```
