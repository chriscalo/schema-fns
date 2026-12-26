// Every Viaticus model, written as functions.

import {
  required, optional, type, string, number, oneOf,
} from "#/schema.js";
import {
  model, identifier, immutable, outputOnly, inputOnly, defaultsTo,
  datesInOrder, increasingOrEqual, sharedFields,
} from "#/model.js";
import {
  id, title, money, accountName, categoryName, transactionType,
  transactionAmount, wholeNumber, quantity,
} from "./checks.js";


// Shared by more than one model

const ownedFields = sharedFields(
  identifier("id"),
  outputOnly("userID", id()),
);

const accountFields = sharedFields(
  required("name", title()),
  outputOnly("include", type(Boolean)),
);

const transactionFields = sharedFields(
  required("description", title()),
  required("account", accountName()),
  required("amount", transactionAmount()),
  optional("type", transactionType()),
  optional("category", categoryName()),
);


// The models

export const AccountModel = model(
  ownedFields("id", "userID"),
  accountFields("name", "include"),
  required("type", oneOf("ASSET", "LIABILITY")),
  optional("institutionID", string.maxLength(32)),
  optional("websiteLink", string.maxLength(2048), string.url()),
);

export const ExpenseModel = model(
  ownedFields("id", "userID"),
  accountFields("name", "include"),
  required("movingAverageDays", wholeNumber(), number.min(1)),
);

export const GoalModel = model(
  ownedFields("id", "userID"),
  accountFields("name", "include"),
  required("startDate", string.isoDate()),
  optional("startAmount", defaultsTo(0), money(), number.nonNegative()),
  required("targetDate", string.isoDate()),
  required("targetAmount", money(), number.positive()),
  outputOnly("dailyAmount", money()),
  
  datesInOrder("startDate", "targetDate"),
  increasingOrEqual("startAmount", "targetAmount"),
);

export const InvestmentModel = model(
  ownedFields("id", "userID"),
  accountFields("name", "include"),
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
  ownedFields("id", "userID"),
  transactionFields("description", "account", "amount", "type", "category"),
  required("date", string.isoDate()),
  outputOnly("bankID", optional(), string.maxLength(128)),
);

export const ImportedTransactionModel = model(
  ownedFields("id", "userID"),
  transactionFields("description", "account", "amount"),
  required("date", string.isoDate()),
  required("bankID", string.maxLength(128)),
);

export const ReminderModel = model(
  ownedFields("id", "userID"),
  transactionFields("description", "type", "category"),
  transactionFields(optional("account"), optional("amount")),
  required("startDate", string.isoDate()),
  required("monthsBetween", wholeNumber(), number.min(0), number.max(24)),
  optional("link", string.maxLength(50), string.url()),
);

export const TaskModel = model(
  ownedFields("id", "userID"),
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
