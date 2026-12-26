import { required, optional, string } from "#/schema.js";
import {
  model, identifier, immutable, outputOnly, defaultsTo, datesInOrder,
  increasingOrEqual,
} from "#/model.js";
import { id, money } from "./checks.js";

export const GoalModel = model(
  identifier("id"),
  required("accountID", immutable(), id()),
  required("name", string.maxLength(191)),
  required("startDate", string.isoDate()),
  optional("startAmount", defaultsTo(0), money()),
  required("targetDate", string.isoDate()),
  required("targetAmount", money()),
  optional("notes", string.maxLength(1000)),
  outputOnly("createdOn", string.isoDate()),
  
  datesInOrder("startDate", "targetDate"),
  increasingOrEqual("startAmount", "targetAmount"),
);
