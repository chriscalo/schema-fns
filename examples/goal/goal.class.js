import {
  Model, IdentifierField, TextField, DateField, DateOrderRule,
  ComparisonRule,
} from "#/model.js";
import {
  TitleField, MoneyField, ReferenceField,
} from "#/examples/viaticus/field-classes.js";

export class Goal extends Model {
  static fields = {
    id: new IdentifierField(),
    accountID: new ReferenceField({ immutable: true }),
    name: new TitleField(),
    startDate: new DateField(),
    startAmount: new MoneyField({ min: 0, default: 0 }),
    targetDate: new DateField(),
    targetAmount: new MoneyField({ min: 0 }),
    notes: new TextField({ maxLength: 1000, optional: true }),
    createdOn: new DateField({ outputOnly: true }),
  };
  
  static rules = {
    endsAfterItStarts: new DateOrderRule("startDate", "targetDate"),
    targetCoversStart: new ComparisonRule("startAmount", "<=", "targetAmount"),
  };
  
  get amountToSave() {
    return this.targetAmount - this.startAmount;
  }
};
