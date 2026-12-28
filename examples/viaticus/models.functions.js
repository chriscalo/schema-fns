// Every Viaticus model, written as functions.

import {
  model, field, rule, identifier, reference, digits, text, date, boolean,
  choice, webAddress, emailAddress, optional, outputOnly, immutable, inputOnly,
  defaultsTo, minLength, maxLength, min, max, moreThan, dateOrderRule,
  comparisonRule,
} from "#/model.js";
import {
  title, accountName, categoryName, transactionType, count, money,
  transactionAmount, quantity,
} from "./kinds.js";

export const Account = model(
  field("id", identifier(digits())),
  field("userID", reference(), digits(), outputOnly()),
  field("name", title()),
  field("include", boolean(), outputOnly()),
  field("type", choice(["ASSET", "LIABILITY"])),
  field("institutionID", text(), maxLength(32), defaultsTo("")),
  field("websiteLink", webAddress(), maxLength(2048), defaultsTo("")),
);

export const Expense = model(
  field("id", identifier(digits())),
  field("userID", reference(), digits(), outputOnly()),
  field("name", title()),
  field("include", boolean(), outputOnly()),
  field("movingAverageDays", count(), min(1)),
);

export const Goal = model(
  field("id", identifier(digits())),
  field("userID", reference(), digits(), outputOnly()),
  field("name", title()),
  field("include", boolean(), outputOnly()),
  field("startDate", date()),
  field("startAmount", money(), min(0), defaultsTo(0)),
  field("targetDate", date()),
  field("targetAmount", money(), moreThan(0)),
  field("dailyAmount", money(), outputOnly()),
  
  rule("endsAfterItStarts", dateOrderRule("startDate", "targetDate")),
  rule(
    "targetCoversStart",
    comparisonRule("startAmount", "<=", "targetAmount"),
  ),
);

export const Investment = model(
  field("id", identifier(digits())),
  field("userID", reference(), digits(), outputOnly()),
  field("name", title()),
  field("include", boolean(), outputOnly()),
  field("cashBalance", money(), defaultsTo(0)),
);

export const Holding = model(
  field("id", identifier(digits())),
  field("investmentID", reference(), digits(), immutable()),
  field("symbol", text(), minLength(1), maxLength(8)),
  field("acquisitionDate", date(), outputOnly(), optional()),
  field("acquisitionPrice", money()),
  field("quantity", quantity()),
);

export const Transaction = model(
  field("id", identifier(digits())),
  field("userID", reference(), digits(), outputOnly()),
  field("date", date()),
  field("description", title()),
  field("account", accountName()),
  field("amount", transactionAmount()),
  field("type", transactionType(), optional()),
  field("category", categoryName(), defaultsTo("")),
  field("bankID", text(), maxLength(128), outputOnly(), optional()),
);

export const ImportedTransaction = model(
  field("id", identifier(digits())),
  field("userID", reference(), digits(), outputOnly()),
  field("date", date()),
  field("description", title()),
  field("account", accountName()),
  field("amount", transactionAmount()),
  field("bankID", text(), minLength(1), maxLength(128)),
);

export const Reminder = model(
  field("id", identifier(digits())),
  field("userID", reference(), digits(), outputOnly()),
  field("description", title()),
  field("account", accountName(), defaultsTo("")),
  field("amount", transactionAmount(), optional()),
  field("type", transactionType(), optional()),
  field("category", categoryName(), defaultsTo("")),
  field("startDate", date()),
  field("monthsBetween", count(), max(24)),
  field("link", webAddress(), maxLength(50), defaultsTo("")),
);

export const Task = model(
  field("id", identifier(digits())),
  field("userID", reference(), digits(), outputOnly()),
  field("name", title(), outputOnly()),
  field("description", text(), maxLength(2048), outputOnly()),
  field("dueDate", date(), outputOnly(), optional()),
  field("complete", boolean(), defaultsTo(false)),
);

export const User = model(
  field("id", identifier(digits())),
  field("username", text(), minLength(3), maxLength(20)),
  field("password", text(), minLength(8), maxLength(128), inputOnly()),
  field("firstName", text(), maxLength(20), defaultsTo("")),
  field("lastName", text(), maxLength(20), defaultsTo("")),
  field("email", emailAddress(), maxLength(50), defaultsTo("")),
);
