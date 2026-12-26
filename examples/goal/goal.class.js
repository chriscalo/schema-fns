import {
  Model, IdentifierField, TextField, DateField, DateOrderRule,
  ComparisonRule, optional, outputOnly, immutable, defaultsTo, maxLength, min,
} from "#/model.js";
import {
  TitleField, MoneyField, ReferenceField,
} from "#/examples/viaticus/field-classes.js";

export class Goal extends Model {
  static id = new IdentifierField();
  static accountID = new ReferenceField(immutable());
  static name = new TitleField();
  static startDate = new DateField();
  static startAmount = new MoneyField(min(0), defaultsTo(0));
  static targetDate = new DateField();
  static targetAmount = new MoneyField(min(0));
  static notes = new TextField(maxLength(1000), optional());
  static createdOn = new DateField(outputOnly());
  
  static endsAfterItStarts = new DateOrderRule("startDate", "targetDate");
  static targetCoversStart = new ComparisonRule(
    "startAmount",
    "<=",
    "targetAmount",
  );
  
  get amountToSave() {
    return this.targetAmount - this.startAmount;
  }
};
