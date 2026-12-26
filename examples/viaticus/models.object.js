// Every Viaticus model, written as objects.

import {
  required, optional, type, string, number, oneOf,
} from "#/schema.js";
import {
  model, identifier, immutable, outputOnly, inputOnly, defaultsTo,
  datesInOrder, increasingOrEqual,
} from "#/model.js";
import {
  id, title, date, money, quantity, wholeNumber, webAddress, accountName,
  categoryName, transactionType, transactionAmount,
} from "./kinds.js";

export const AccountModel = model({
  fields: {
    id: identifier(),
    userID: outputOnly(id()),
    name: required(title()),
    include: outputOnly(type(Boolean)),
    type: required(oneOf("ASSET", "LIABILITY")),
    institutionID: optional(string.maxLength(32)),
    websiteLink: optional(webAddress(), string.maxLength(2048)),
  },
});

export const ExpenseModel = model({
  fields: {
    id: identifier(),
    userID: outputOnly(id()),
    name: required(title()),
    include: outputOnly(type(Boolean)),
    movingAverageDays: required(wholeNumber(), number.min(1)),
  },
});

export const GoalModel = model({
  fields: {
    id: identifier(),
    userID: outputOnly(id()),
    name: required(title()),
    include: outputOnly(type(Boolean)),
    startDate: required(date()),
    startAmount: optional(defaultsTo(0), money(), number.min(0)),
    targetDate: required(date()),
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
    id: identifier(),
    userID: outputOnly(id()),
    name: required(title()),
    include: outputOnly(type(Boolean)),
    cashBalance: optional(defaultsTo(0), money()),
  },
});

export const HoldingModel = model({
  fields: {
    id: identifier(),
    investmentID: required(immutable(), id()),
    symbol: required(string.maxLength(8)),
    acquisitionDate: outputOnly(optional(), date()),
    acquisitionPrice: required(money()),
    quantity: required(quantity()),
  },
});

export const TransactionModel = model({
  fields: {
    id: identifier(),
    userID: outputOnly(id()),
    date: required(date()),
    description: required(title()),
    account: required(accountName()),
    amount: required(transactionAmount()),
    type: optional(transactionType()),
    category: optional(categoryName()),
    bankID: outputOnly(optional(), string.maxLength(128)),
  },
});

export const ImportedTransactionModel = model({
  fields: {
    id: identifier(),
    userID: outputOnly(id()),
    date: required(date()),
    description: required(title()),
    account: required(accountName()),
    amount: required(transactionAmount()),
    bankID: required(string.maxLength(128)),
  },
});

export const ReminderModel = model({
  fields: {
    id: identifier(),
    userID: outputOnly(id()),
    description: required(title()),
    account: optional(accountName()),
    amount: optional(transactionAmount()),
    type: optional(transactionType()),
    category: optional(categoryName()),
    startDate: required(date()),
    monthsBetween: required(wholeNumber(), number.min(0), number.max(24)),
    link: optional(webAddress(), string.maxLength(50)),
  },
});

export const TaskModel = model({
  fields: {
    id: identifier(),
    userID: outputOnly(id()),
    name: outputOnly(title()),
    description: outputOnly(string.maxLength(2048)),
    dueDate: outputOnly(optional(), date()),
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
    email: optional(string.email(), string.maxLength(50)),
  },
});
