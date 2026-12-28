# How a model works

Copied from [`model.js`](/model.js).

## The `Model` class, and how fields get their values

```javascript
/**
 * One kind of thing, such as a goal. A subclass lists its fields and the rules
 * between them, and everything else comes from those: the schema for each
 * operation, the inputs in a form, and the table in a database.
 * 
 *     class Goal extends Model {
 *       id = identifier(digits());
 *       startDate = date();
 *       targetDate = date();
 *       
 *       inOrder = dateOrderRule("startDate", "targetDate");
 *     }
 * 
 * A goal can be unfinished or wrong, such as while someone's filling in a form.
 * `goal.errors` says what's wrong with it. Nothing saves it until that's fixed.
 */
export class Model {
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
  
  /** For a whole record, with everything in it, such as one from a database. */
  static get recordSchema() {
    return definitionOf(this).schemaFor("record");
  }
  
  /** The fields and rules as plain data, for a form or a table to read. */
  static describe() {
    return definitionOf(this).description;
  }
  
  /** The fields that can be sent in an operation, or that it returns. */
  static fieldsFor(operation) {
    return definitionOf(this).fieldsFor(operation);
  }
  
  constructor(values = {}) {
    if (classToRead === new.target) {
      classToRead = null;
      startReading();
      return;
    }
    const definition = definitionOf(new.target);
    const filledIn = definition.fillIn(values);
    const parts = partsGivenTo(new.target);
    if (parts) Object.assign(this, filledIn);
    else startFilling(new.target.name, definition.steps, filledIn);
  }
  
  /**
   * What's wrong, by the name of the field, such as `{ name: "…" }`. One that
   * has no ID yet is checked as a new one.
   */
  get errors() {
    const { identifier, schemaFor, fieldsFor } = definitionOf(this.constructor);
    const isNew = isEmpty(this[identifier]);
    const values = { ...this };
    if (isNew) {
      const allowed = fieldsFor("create");
      for (const name of Object.keys(this.constructor.describe().fields)) {
        if (!allowed.includes(name)) delete values[name];
      }
    }
    const { errors = [] } =
      schemaFor(isNew ? "create" : "record").validate(values);
    const messages = errors.map(({ path, message }) => [path[0], message]);
    return Object.fromEntries(messages.reverse());
  }
  
  /** Returns a copy with every editable field replaced. */
  update(input) {
    return change(this, "update", input);
  }
  
  /** Returns a copy with only the given fields changed. */
  patch(changes) {
    return change(this, "patch", changes);
  }
  
  /** Whether two records are about the same thing. */
  isSameEntity(other) {
    const { identifier } = definitionOf(this.constructor);
    return this[identifier] === other?.[identifier];
  }
  
  /** Whether two records have the same value in every field. */
  isSameRecord(other) {
    const { fields } = definitionOf(this.constructor).description;
    return Object.keys(fields).every((name) => {
      return isSameValue(this[name], other?.[name]);
    });
  }
  
  /** What Node.js logs. Leaves out the rules, which have no value here. */
  [Symbol.for("nodejs.util.inspect.custom")](depth, options, inspect) {
    const { rules } = this.constructor.describe();
    const shown = Object.entries(this).filter(([ name ]) => !(name in rules));
    const { name } = this.constructor;
    return `${name} ${inspect(Object.fromEntries(shown), options)}`;
  }
  
  /** Leaves out what never comes back, such as a password. */
  toJSON() {
    const names = definitionOf(this.constructor).fieldsFor("output");
    return Object.fromEntries(names.map((name) => [name, this[name]]));
  }
};

// JavaScript runs a class's fields again for every `new Goal(record)`, right
// after Model's constructor:
// 
//     name = title();
// 
// The first time, title() returns the definition of a title, and Model takes
// note of it. Every time after that, title() returns this goal's name, so
// `goal.name` is "Boat". The calls always come in the same order, which is how
// each one is matched with its field.

let classToRead = null;
let current = null;

// To notice `name = text`, without its parentheses
const definers = new WeakSet();

function startReading() {
  current = { isReading: true, steps: [], outer: current };
}

function startFilling(modelName, steps, record) {
  if (steps.length === 0) return;
  // If one of the class's own fields throws, the rest never run. Making a
  // record never waits for anything, so whatever is left by then is cleared.
  if (current === null) queueMicrotask(() => { current = null; });
  current = { modelName, steps, record, position: 0, outer: current };
}

/** Every function that defines a field or a rule makes it through this. */
function define(definer, makeDefinition) {
  if (current === null) return makeDefinition();
  if (current.isReading) {
    const definition = makeDefinition();
    current.steps.push({ definer, definition });
    return definition;
  }
  
  const { modelName, steps, record, position } = current;
  const step = steps[position];
  if (step.definer !== definer) {
    current = current.outer;
    throw new TypeError(
      `${modelName} has to define the same fields, in the same order, every ` +
      "time.",
    );
  }
  current.position += 1;
  if (current.position === steps.length) current = current.outer;
  if (step.name === undefined) return step.definition;
  return step.isRule ? undefined : record[step.name];
}

function readModel(ModelClass) {
  const parts = partsGivenTo(ModelClass);
  if (parts) return { entries: Object.entries(parts), steps: [] };
  
  const outer = current;
  classToRead = ModelClass;
  try {
    const entries = Object.entries(new ModelClass({}));
    const steps = current.steps.map(({ definer, definition }) => {
      const [ name ] =
        entries.find(([ , value ]) => value === definition) ?? [];
      const isRule = definition instanceof Rule;
      return { definer, definition, name, isRule };
    });
    return { entries, steps };
  } finally {
    classToRead = null;
    current = outer;
  }
}

// The fields and rules that each call to model() was given
const givenParts = new WeakMap();

function partsGivenTo(ModelClass) {
  if (ModelClass === Model || ModelClass === null) return undefined;
  return givenParts.get(ModelClass) ??
    partsGivenTo(Object.getPrototypeOf(ModelClass));
}

function change(record, operation, input) {
  const { identifier, schemaFor, valuesIn } = definitionOf(record.constructor);
  const changes = schemaFor(operation).assert({
    [identifier]: record[identifier],
    ...input,
  }).value;
  if (!record.isSameEntity(changes)) {
    throw new TypeError(
      `The input to ${operation}() is for a different record.`,
    );
  }
  const changed = { ...valuesIn(record), ...changes };
  return new record.constructor(schemaFor("record").assert(changed).value);
}

/**
 * Makes a model from an object with `fields` and `rules`, or from a list made
 * with field() and rule(). A class can extend it, to add its own methods:
 * 
 *     class Goal extends model({ fields: { … }, rules: { … } }) {
 *       get amountToSave() { … }
 *     }
 */
export function model(...parts) {
  const entries = isPlainObject(parts[0]) ?
    entriesIn(parts[0]) :
    parts.map(toEntry);
  
  const definitions = {};
  for (const [ name, value ] of entries) {
    if (Object.hasOwn(definitions, name)) {
      throw new TypeError(`${name} is in the model twice.`);
    }
    definitions[name] = value;
  }
  
  const ModelClass = class extends Model {};
  givenParts.set(ModelClass, definitions);
  return ModelClass;
};

export function field(name, ...checks) {
  return new Part(name, schema(...checks));
};

export function rule(name, check) {
  return new Part(name, check);
};

class Part {
  constructor(name, value) {
    Object.assign(this, { name, value });
  }
}

function toEntry(part) {
  if (!(part instanceof Part)) {
    throw new TypeError("A model is made of field() and rule().");
  }
  return [part.name, part.value];
}

function entriesIn({ fields = {}, rules = {}, ...others }) {
  const [ unknown ] = Object.keys(others);
  if (unknown) {
    throw new TypeError(`A model has fields and rules, not ${unknown}.`);
  }
  return [...Object.entries(fields), ...Object.entries(rules)];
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
  definers.add(defineField);
  return defineField;
  
  function defineField(...more) {
    return define(defineField, () => schema(...checks, ...more));
  }
};

export const text = kind(string(), savableText());

// Past these limits, JavaScript can't tell one whole number from the next.
export const wholeNumber = kind(
  number.integer(),
  number.min(Number.MIN_SAFE_INTEGER),
  number.max(Number.MAX_SAFE_INTEGER),
);
export const decimal = kind(number.finite());
export const date = kind(string.isoDate());
export const boolean = kind(type(Boolean));
export const webAddress = kind(string.url());
export const emailAddress = kind(string.email());

/**
 * The record's own ID. It never changes, and it's always text, because
 * JavaScript and JSON quietly round a number that's too big. A check says what
 * it looks like: `identifier(digits())` or `identifier(uuid())`.
 */
export const identifier = kind(attribute({ identifier: true }), string());

/** The ID of another record. It takes the same checks. */
export const reference = kind(string());

export function choice(values, ...more) {
  return define(choice, () => schema(oneOf(...values), ...more));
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

/**
 * A whole number written as text, for an ID that a database counts up. It has
 * up to 18 digits, which every database can hold. "042" isn't one, since a
 * database would return it as "42".
 */
export function digits() {
  return new Validator(function requireDigits(value) {
    if (typeof value !== "string" || !/^[1-9][0-9]{0,17}$/.test(value)) {
      throw new ValidationError({
        message: 'Value must be up to 18 digits in text, such as "42"',
        details: { value },
      });
    }
  }).withFacts({ type: String }, { digits: true });
};

const uuidPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * A long random ID that an app can make by itself, with crypto.randomUUID().
 * It has to be lowercase, since a database would return it that way.
 */
export function uuid() {
  return new Validator(function requireUUID(value) {
    if (typeof value !== "string" || !uuidPattern.test(value)) {
      throw new ValidationError({
        message: "Value must be a UUID in lowercase",
        details: { value },
      });
    }
  }).withFacts({ type: String }, { uuid: true });
};

/**
 * Refuses the two things that text in JavaScript can hold and a database can't:
 * the character with the code 0, and half of an emoji.
 */
export function savableText() {
  return new Validator(function requireSavable(value) {
    const isSavable =
      typeof value !== "string" ||
      (value.isWellFormed() && !value.includes("\0"));
    if (!isSavable) {
      throw new ValidationError({
        message: "Text has a character that can't be saved",
        details: { value },
      });
    }
  }).withFacts({ type: String });
};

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
    if (isEmpty(first) || isEmpty(second)) return true;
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
  return define(dateOrderRule, () => new DateOrderRule(first, second));
};

export function comparisonRule(first, operator, second) {
  return define(comparisonRule, () => {
    return new ComparisonRule(first, operator, second);
  });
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
    const { entries, steps } = readModel(ModelClass);
    this.steps = steps;
    const definitions = entries.filter(([ name, value ]) => {
      return isDefinition(name, value);
    });
    const givenRules = definitions
      .filter(([ , value ]) => value instanceof Rule);
    const checks = definitions
      .filter(([ , value ]) => !(value instanceof Rule))
      .map(([ name, value ]) => [name, value]);
    for (const [ name ] of definitions) {
      if (name in ModelClass.prototype) {
        throw new TypeError(`${name}: every model already has that name.`);
      }
    }
    this.checks = Object.fromEntries(checks);
    
    const fields = Object.fromEntries(checks.map(([ name, check ]) => {
      return [name, Object.freeze(describeField(name, check))];
    }));
    const rules = givenRules.map(([ name, given ]) => {
      return [name, Object.freeze(describeRule(name, given, fields))];
    });
    this.rules = givenRules.map(([ , value ]) => value);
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
    this.valuesIn = this.valuesIn.bind(this);
    this.fieldsFor = this.fieldsFor.bind(this);
    
    // What else is on a record: its rules, which are undefined there, and
    // anything that the class adds
    this.otherNames = new Set(
      entries.map(([ name ]) => name).filter((name) => !(name in fields)),
    );
  }
  
  /** Every field, with its default or an empty value if it wasn't given. */
  fillIn(values) {
    const { fields } = this.description;
    const given = this.withoutOthers(values);
    const errors = unexpectedFields(fields, "record", given);
    if (errors.length > 0) throw new ValidationAggregateError(errors);
    return Object.fromEntries(
      Object.entries(fields).map(function start([ name, field ]) {
        const empty = isText(field) && !field.optional ? "" : null;
        return [name, given[name] ?? field.default ?? empty];
      }),
    );
  }
  
  // A record's own class put these there, so they aren't mistakes.
  withoutOthers(input) {
    if (!isPlainObject(input)) return input;
    const isRecord = input instanceof Model;
    return Object.fromEntries(
      Object.entries(input).filter(([ name, value ]) => {
        const isExpected = isRecord || value === undefined;
        return !(isExpected && this.otherNames.has(name));
      }),
    );
  }
  
  /** Only the fields of a record, without anything else that its class adds. */
  valuesIn(record) {
    const names = Object.keys(this.description.fields)
      .filter((name) => record[name] !== undefined);
    return Object.fromEntries(names.map((name) => [name, record[name]]));
  }
  
  fieldsFor(operation) {
    const { fields } = this.description;
    return Object.keys(fields).filter(function isAllowed(name) {
      return !reasonNotAllowed(fields[name], operation);
    });
  }
  
  schemaFor(operation) {
    this.#schemas[operation] ??= new Validator((input) => {
      return checkInput(this, operation, this.withoutOthers(input));
    });
    return this.#schemas[operation];
  }
}
```

## Checking the input to an operation

```javascript
// Anything else that a class sets, such as `isOpen = false`, is its own.
function isDefinition(name, value) {
  if (value instanceof Rule) return true;
  if (value instanceof Validator) return true;
  const isMistake = value === undefined || definers.has(value);
  if (isMistake) {
    throw new TypeError(
      `${name}: this has to be a kind of field, such as text(), or a rule.`,
    );
  }
  return false;
}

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
    const result = isMissing(value, field) ?
      checkMissing(name, field, operation, value) :
      checkValue(name, checks[name], value, field);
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

function checkValue(name, check, value, field) {
  if (value === "" && field.default === "") return { value };
  const result = check.validate(value);
  if (result.valid) {
    // JavaScript has a -0, which means the same as 0.
    return { value: result.value === 0 ? 0 : result.value };
  }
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
  
  // What an operation returns has already been saved, so nothing's filled in.
  const canFillIn = field.default !== undefined && operation !== "output";
  if (canFillIn) return { value: field.default };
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
  const { default: defaultValue } = description;
  const isEmptyText = defaultValue === "" && isText(description);
  if (defaultValue !== undefined && !isEmptyText) check.assert(defaultValue);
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
function isEmpty(value) {
  return value === undefined || value === null || value === "";
}

// A form sends an empty string for an empty input. That's a real value for a
// field that allows empty text. For any other, such as a date, it's missing.
function isMissing(value, field) {
  if (value !== "") return isEmpty(value);
  if (field.default === "") return false;
  const { minLength = 0, format, identifier } = field;
  return !isText(field) || format || identifier || minLength > 0;
}

// Text that a person writes, and not an ID or one of a list of choices
function isText({ type, digits, uuid, values }) {
  return type === "text" && !digits && !uuid && !values;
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
  if (value === null || value === undefined) {
    return other === null || other === undefined;
  }
  return value === other || JSON.stringify(value) === JSON.stringify(other);
}
```
