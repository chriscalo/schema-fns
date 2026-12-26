import { required, optional, string } from "#/schema.js";
import {
  Model, identifier, immutable, outputOnly, defaultsTo, datesInOrder,
  increasingOrEqual,
} from "#/model.js";
import { id, money } from "./checks.js";

export class GoalModel extends Model {
  id = identifier();
  accountID = required(immutable(), id());
  name = required(string.maxLength(191));
  startDate = required(string.isoDate());
  startAmount = defaultsTo(0, money());
  targetDate = required(string.isoDate());
  targetAmount = required(money());
  notes = optional(string.maxLength(1000));
  createdOn = outputOnly(string.isoDate());
  
  endsAfterItStarts = datesInOrder(this.startDate, this.targetDate);
  targetCoversStart = increasingOrEqual(this.startAmount, this.targetAmount);
};
