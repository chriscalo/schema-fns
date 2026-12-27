// What both small versions share: a field is a type and its limits.

export class Field {
  constructor({ type, maxLength = Infinity, min = -Infinity }) {
    Object.assign(this, { type, maxLength, min });
  }
  
  accepts(value) {
    if (typeof value !== this.type) return false;
    if (this.type === "string") return value.length <= this.maxLength;
    return value >= this.min;
  }
};

export function check(fields, record) {
  for (const [ name, field ] of Object.entries(fields)) {
    if (!field.accepts(record[name])) throw new TypeError(`${name} is wrong`);
  }
};
