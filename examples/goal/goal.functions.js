import {
  model, field, rule, identifier, reference, digits, text, date, optional,
  outputOnly, immutable, defaultsTo, maxLength, min, dateOrderRule,
  comparisonRule,
} from "#/model.js";
import { title, money } from "#/examples/viaticus/kinds.js";

export const Goal = model(
  field("id", identifier(digits())),
  field("accountID", reference(), digits(), immutable()),
  field("name", title()),
  field("startDate", date()),
  field("startAmount", money(), min(0), defaultsTo(0)),
  field("targetDate", date()),
  field("targetAmount", money(), min(0)),
  field("notes", text(), maxLength(1000), optional()),
  field("createdOn", date(), outputOnly()),
  
  rule("endsAfterItStarts", dateOrderRule("startDate", "targetDate")),
  rule(
    "targetCoversStart",
    comparisonRule("startAmount", "<=", "targetAmount"),
  ),
);
