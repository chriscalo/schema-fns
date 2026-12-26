import { required, optional, string } from "#/schema.js";
import {
  model, identifier, immutable, outputOnly, defaultsTo, datesInOrder,
  increasingOrEqual,
} from "#/model.js";
import { id, money } from "./checks.js";

export const GoalModel = model({
  fields: {
    id: identifier(),
    accountID: required(immutable(), id()),
    name: required(string.maxLength(191)),
    startDate: required(string.isoDate()),
    startAmount: optional(defaultsTo(0), money()),
    targetDate: required(string.isoDate()),
    targetAmount: required(money()),
    notes: optional(string.maxLength(1000)),
    createdOn: outputOnly(string.isoDate()),
  },
  
  rules: {
    endsAfterItStarts: datesInOrder("startDate", "targetDate"),
    targetCoversStart: increasingOrEqual("startAmount", "targetAmount"),
  },
});
