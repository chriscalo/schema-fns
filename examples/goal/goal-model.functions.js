import { key, required, optional, string } from "#/schema.js";
import {
  model, identifier, immutable, outputOnly, defaultsTo, datesInOrder,
  increasingOrEqual,
} from "#/model.js";
import { id, money } from "./checks.js";

export const GoalModel = model(
  key("id", identifier()),
  key("accountID", required(), immutable(), id()),
  key("name", required(), string.maxLength(191)),
  key("startDate", required(), string.isoDate()),
  key("startAmount", defaultsTo(0), money()),
  key("targetDate", required(), string.isoDate()),
  key("targetAmount", required(), money()),
  key("notes", optional(), string.maxLength(1000)),
  key("createdOn", outputOnly(), string.isoDate()),
  
  datesInOrder("startDate", "targetDate"),
  increasingOrEqual("startAmount", "targetAmount"),
);
