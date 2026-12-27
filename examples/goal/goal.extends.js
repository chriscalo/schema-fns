import {
  model, identifier, reference, digits, text, date, outputOnly, immutable,
  defaultsTo, maxLength, min, dateOrderRule, comparisonRule,
} from "#/model.js";
import { title, money } from "#/examples/viaticus/kinds.js";

export class Goal extends model({
  fields: {
    id: identifier(digits()),
    accountID: reference(digits(), immutable()),
    name: title(),
    startDate: date(),
    startAmount: money(min(0), defaultsTo(0)),
    targetDate: date(),
    targetAmount: money(min(0)),
    notes: text(maxLength(1000), defaultsTo("")),
    createdOn: date(outputOnly()),
  },
  
  rules: {
    endsAfterItStarts: dateOrderRule("startDate", "targetDate"),
    targetCoversStart: comparisonRule("startAmount", "<=", "targetAmount"),
  },
}) {
  get amountToSave() {
    return this.targetAmount - this.startAmount;
  }
};
