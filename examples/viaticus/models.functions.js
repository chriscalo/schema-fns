// Every Viaticus model, written as functions.

import {
  required, optional, type, string, number, oneOf,
} from "#/schema.js";
import {
  model, identifier, immutable, outputOnly, inputOnly, defaultsTo,
  datesInOrder, increasingOrEqual,
} from "#/model.js";
import {
  id, title, money, accountName, categoryName, transactionType,
  transactionAmount, wholeNumber, quantity,
} from "./checks.js";


// Shared by more than one model

function ownedFields() {
  return [
    identifier("id"),
    outputOnly("userID", id()),
  ];
}

function accountFields() {
  return [
    ...ownedFields(),
    required("name", title()),
    outputOnly("include", type(Boolean)),
  ];
}

// `kind` is required for a transaction, and optional for a reminder of one.
function transactionFields(kind) {
  return [
    ...ownedFields(),
    required("description", title()),
    kind("account", accountName()),
    kind("amount", transactionAmount()),
  ];
}

function sortingFields() {
  return [
    optional("type", transactionType()),
    optional("category", categoryName()),
  ];
}


// The models

export const AccountModel = model(
  ...accountFields(),
  required("type", oneOf("ASSET", "LIABILITY")),
  optional("institutionID", string.maxLength(32)),
  optional("websiteLink", string.maxLength(2048), string.url()),
);

export const ExpenseModel = model(
  ...accountFields(),
  required("movingAverageDays", wholeNumber(), number.min(1)),
);

export const GoalModel = model(
  ...accountFields(),
  required("startDate", string.isoDate()),
  optional("startAmount", defaultsTo(0), money(), number.nonNegative()),
  required("targetDate", string.isoDate()),
  required("targetAmount", money(), number.positive()),
  outputOnly("dailyAmount", money()),
  
  datesInOrder("startDate", "targetDate"),
  increasingOrEqual("startAmount", "targetAmount"),
);

export const InvestmentModel = model(
  ...accountFields(),
  optional("cashBalance", defaultsTo(0), money()),
);

export const HoldingModel = model(
  identifier("id"),
  required("investmentID", immutable(), id()),
  required("symbol", string.maxLength(8)),
  outputOnly("acquisitionDate", optional(), string.isoDate()),
  required("acquisitionPrice", money()),
  required("quantity", quantity()),
);

export const TransactionModel = model(
  ...transactionFields(required),
  ...sortingFields(),
  required("date", string.isoDate()),
  outputOnly("bankID", optional(), string.maxLength(128)),
);

export const ImportedTransactionModel = model(
  ...transactionFields(required),
  required("date", string.isoDate()),
  required("bankID", string.maxLength(128)),
);

export const ReminderModel = model(
  ...transactionFields(optional),
  ...sortingFields(),
  required("startDate", string.isoDate()),
  required("monthsBetween", wholeNumber(), number.min(0), number.max(24)),
  optional("link", string.maxLength(50), string.url()),
);

export const TaskModel = model(
  ...ownedFields(),
  outputOnly("name", title()),
  outputOnly("description", string.maxLength(2048)),
  outputOnly("dueDate", optional(), string.isoDate()),
  optional("complete", defaultsTo(false), type(Boolean)),
);

export const UserModel = model(
  identifier("id"),
  required("username", string.minLength(3), string.maxLength(20)),
  required("password", inputOnly(), string.minLength(8), string.maxLength(128)),
  optional("firstName", string.maxLength(20)),
  optional("lastName", string.maxLength(20)),
  optional("email", string.maxLength(50), string.email()),
);
