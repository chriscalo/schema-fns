// The smallest version of `name = new TitleField()`

import { Field, check } from "./field.js";

export class Model {
  static fields() {
    return Object.fromEntries(Object.entries(new this()));
  }
  
  constructor(record) {
    if (!record) return; // only reading the class
    check(new.target.fields(), record);
    
    return new Proxy(this, {
      // Runs each time that JavaScript is about to put a field on the goal
      defineProperty(goal, name, property) {
        const isField = property.value instanceof Field;
        const changed = isField ?
          { ...property, value: record[name] } :
          property;
        return Reflect.defineProperty(goal, name, changed);
      },
    });
  }
};

export class TitleField extends Field {
  constructor() {
    super({ type: "string", maxLength: 191 });
  }
};

export class MoneyField extends Field {
  constructor({ min } = {}) {
    super({ type: "number", min });
  }
};
