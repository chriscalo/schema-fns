import {
  Model, identifier, text, date, optional, outputOnly, immutable, defaultsTo,
  maxLength, min, dateOrderRule, comparisonRule,
} from "#/model.js";
import { title, money, reference } from "#/examples/viaticus/kinds.js";

export class Goal extends Model {
  static id = identifier();
  static accountID = reference(immutable());
  static name = title();
  static startDate = date();
  static startAmount = money(min(0), defaultsTo(0));
  static targetDate = date();
  static targetAmount = money(min(0));
  static notes = text(maxLength(1000), optional());
  static createdOn = date(outputOnly());
  
  static endsAfterItStarts = dateOrderRule("startDate", "targetDate");
  static targetCoversStart = comparisonRule(
    "startAmount",
    "<=",
    "targetAmount",
  );
  
  get amountToSave() {
    return this.targetAmount - this.startAmount;
  }
};
