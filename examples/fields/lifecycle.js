// The smallest version of a field's whole life: one definition becomes a
// schema, a column, and a property that checks what's assigned to it.

// A check is a function, and a fact that says the same thing as data. The fact
// says nothing about databases.

export function minLength(limit) {
  return {
    message: `must have at least ${limit} character`,
    passes: (value) => value.length >= limit,
    fact: { minLength: limit },
  };
};

export function maxLength(limit) {
  return {
    message: `must have at most ${limit} characters`,
    passes: (value) => value.length <= limit,
    fact: { maxLength: limit },
  };
};

class Field {
  constructor(checks) {
    this.checks = checks;
  }
  
  validate(name, value) {
    const failed = this.checks.find((check) => !check.passes(value));
    if (failed) throw new TypeError(`${name} ${failed.message}`);
  }
  
  describe() {
    return Object.assign({}, ...this.checks.map((check) => check.fact));
  }
  
  addProperty(record, name) {
    let current;
    Object.defineProperty(record, name, {
      enumerable: true,
      get: () => current,
      set: (value) => {
        this.validate(name, value);
        current = value;
      },
    });
  }
}

export function title() {
  return new Field([minLength(1), maxLength(191)]);
};

let isReading = false;

export function model(Definition) {
  const fields = readFields(Definition);
  
  return class extends Definition {
    static name = Definition.name;
    
    static validate(record) {
      for (const [ name, field ] of Object.entries(fields)) {
        field.validate(name, record[name]);
      }
    }
    
    static describe() {
      return Object.fromEntries(
        Object.entries(fields).map(([ name, field ]) => {
          return [name, field.describe()];
        }),
      );
    }
    
    constructor(record) {
      super(record);
      if (isReading) return;
      for (const [ name, field ] of Object.entries(fields)) {
        field.addProperty(this, name);
        this[name] = record[name];
      }
      Object.preventExtensions(this);
    }
  };
};

function readFields(Definition) {
  isReading = true;
  try {
    const entries = Object.entries(new Definition());
    return Object.fromEntries(
      entries.filter(([ , value ]) => value instanceof Field),
    );
  } finally {
    isReading = false;
  }
}

// Only this part knows about Postgres. It reads facts, and never the model's
// functions.
export function postgresColumns(Model) {
  return Object.entries(Model.describe()).map(([ name, facts ]) => {
    const { minLength, maxLength } = facts;
    return `${name} varchar(${maxLength}) not null ` +
      `check (char_length(${name}) >= ${minLength})`;
  });
};
