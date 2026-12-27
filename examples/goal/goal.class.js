import {
  Model, IdentifierField, ReferenceField, TextField, DateField, DateOrderRule,
  ComparisonRule, digits, optional, outputOnly, immutable, defaultsTo,
  maxLength, min,
} from "#/model.js";
import {
  TitleField, MoneyField,
} from "#/examples/viaticus/field-classes.js";

export class Goal extends Model {
  id = new IdentifierField(digits());
  accountID = new ReferenceField(digits(), immutable());
  name = new TitleField();
  startDate = new DateField();
  startAmount = new MoneyField(min(0), defaultsTo(0));
  targetDate = new DateField();
  targetAmount = new MoneyField(min(0));
  notes = new TextField(maxLength(1000), optional());
  createdOn = new DateField(outputOnly());
  
  endsAfterItStarts = new DateOrderRule("startDate", "targetDate");
  targetCoversStart = new ComparisonRule("startAmount", "<=", "targetAmount");
  
  get amountToSave() {
    return this.targetAmount - this.startAmount;
  }
};
