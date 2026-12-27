// The smallest version of `name = title()`

import { Field, check } from "./field.js";

let values = []; // what the next calls to title() and money() return

export class Model {
  static fields() {
    return Object.fromEntries(Object.entries(new this()));
  }
  
  constructor(record) {
    if (!record) return; // only reading the class
    const fields = new.target.fields();
    check(fields, record);
    values = Object.keys(fields).map((name) => record[name]);
  }
};

function define(options) {
  return values.length > 0 ? values.shift() : new Field(options);
}

export function title() {
  return define({ type: "string", maxLength: 191 });
};

export function money({ min } = {}) {
  return define({ type: "number", min });
};
