// Every Viaticus model, written as objects.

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
  return {
    id: identifier(),
    userID: outputOnly(id()),
  };
}

function accountFields() {
  return {
    ...ownedFields(),
    name: required(title()),
    include: outputOnly(type(Boolean)),
  };
}

// `kind` is required for a transaction, and optional for a reminder of one.
function transactionFields(kind) {
  return {
    ...ownedFields(),
    description: required(title()),
    account: kind(accountName()),
    amount: kind(transactionAmount()),
  };
}

function sortingFields() {
  return {
    type: optional(transactionType()),
    category: optional(categoryName()),
  };
}


// The models

export const AccountModel = model({
  fields: {
    ...accountFields(),
    type: required(oneOf("ASSET", "LIABILITY")),
    institutionID: optional(string.maxLength(32)),
    websiteLink: optional(string.maxLength(2048), string.url()),
  },
});

export const ExpenseModel = model({
  fields: {
    ...accountFields(),
    movingAverageDays: required(wholeNumber(), number.min(1)),
  },
});

export const GoalModel = model({
  fields: {
    ...accountFields(),
    startDate: required(string.isoDate()),
    startAmount: optional(defaultsTo(0), money(), number.nonNegative()),
    targetDate: required(string.isoDate()),
    targetAmount: required(money(), number.positive()),
    dailyAmount: outputOnly(money()),
  },
  
  rules: {
    endsAfterItStarts: datesInOrder("startDate", "targetDate"),
    targetCoversStart: increasingOrEqual("startAmount", "targetAmount"),
  },
});

export const InvestmentModel = model({
  fields: {
    ...accountFields(),
    cashBalance: optional(defaultsTo(0), money()),
  },
});

export const HoldingModel = model({
  fields: {
    id: identifier(),
    investmentID: required(immutable(), id()),
    symbol: required(string.maxLength(8)),
    acquisitionDate: outputOnly(optional(), string.isoDate()),
    acquisitionPrice: required(money()),
    quantity: required(quantity()),
  },
});

export const TransactionModel = model({
  fields: {
    ...transactionFields(required),
    ...sortingFields(),
    date: required(string.isoDate()),
    bankID: outputOnly(optional(), string.maxLength(128)),
  },
});

export const ImportedTransactionModel = model({
  fields: {
    ...transactionFields(required),
    date: required(string.isoDate()),
    bankID: required(string.maxLength(128)),
  },
});

export const ReminderModel = model({
  fields: {
    ...transactionFields(optional),
    ...sortingFields(),
    startDate: required(string.isoDate()),
    monthsBetween: required(wholeNumber(), number.min(0), number.max(24)),
    link: optional(string.maxLength(50), string.url()),
  },
});

export const TaskModel = model({
  fields: {
    ...ownedFields(),
    name: outputOnly(title()),
    description: outputOnly(string.maxLength(2048)),
    dueDate: outputOnly(optional(), string.isoDate()),
    complete: optional(defaultsTo(false), type(Boolean)),
  },
});

export const UserModel = model({
  fields: {
    id: identifier(),
    username: required(string.minLength(3), string.maxLength(20)),
    password: required(inputOnly(), string.minLength(8), string.maxLength(128)),
    firstName: optional(string.maxLength(20)),
    lastName: optional(string.maxLength(20)),
    email: optional(string.maxLength(50), string.email()),
  },
});
