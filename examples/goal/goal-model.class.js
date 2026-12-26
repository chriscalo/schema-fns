import {
  Model, IdentifierField, TextField, DateField, DatesInOrder,
  IncreasingOrEqual,
} from "#/model.js";
import { MoneyField, ReferenceField } from "./fields.js";

export class GoalModel extends Model {
  id = new IdentifierField();
  accountID = new ReferenceField({ immutable: true });
  name = new TextField({ maxLength: 191 });
  startDate = new DateField();
  startAmount = new MoneyField({ default: 0 });
  targetDate = new DateField();
  targetAmount = new MoneyField();
  notes = new TextField({ maxLength: 1000, optional: true });
  createdOn = new DateField({ outputOnly: true });
  
  endsAfterItStarts = new DatesInOrder(this.startDate, this.targetDate);
  targetCoversStart = new IncreasingOrEqual(
    this.startAmount,
    this.targetAmount,
  );
};
