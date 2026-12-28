// The smallest version with a step that turns a definition into a model:
// 
//     const Goal = model(class { name = new TitleField(); });

import { Field, check } from "./field.js";
export { TitleField, MoneyField } from "./with-field-classes.js";

let isReading = false;

export function model(Definition) {
  const fields = readFields(Definition);
  
  return class extends Definition {
    static name = Definition.name;
    static fields = fields;
    
    constructor(record) {
      super(record); // 1. The fields run: this.name = a TitleField
      if (isReading) return;
      check(fields, record);
      for (const name of Object.keys(fields)) {
        this[name] = record[name]; // 2. Then this.name = "Boat"
      }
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
