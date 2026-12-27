// Every Viaticus model, written as objects.

import {
  model, identifier, reference, digits, text, date, boolean, choice, webAddress,
  emailAddress, optional, outputOnly, immutable, inputOnly, defaultsTo,
  minLength, maxLength, min, max, moreThan, dateOrderRule, comparisonRule,
} from "#/model.js";
import {
  title, accountName, categoryName, transactionType, count, money,
  transactionAmount, quantity,
} from "./kinds.js";

export const Account = model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    name: title(),
    include: boolean(outputOnly()),
    type: choice(["ASSET", "LIABILITY"]),
    institutionID: text(maxLength(32), optional()),
    websiteLink: webAddress(maxLength(2048), optional()),
  },
});

export const Expense = model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    name: title(),
    include: boolean(outputOnly()),
    movingAverageDays: count(min(1)),
  },
});

export const Goal = model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    name: title(),
    include: boolean(outputOnly()),
    startDate: date(),
    startAmount: money(min(0), defaultsTo(0)),
    targetDate: date(),
    targetAmount: money(moreThan(0)),
    dailyAmount: money(outputOnly()),
  },
  
  rules: {
    endsAfterItStarts: dateOrderRule("startDate", "targetDate"),
    targetCoversStart: comparisonRule("startAmount", "<=", "targetAmount"),
  },
});

export const Investment = model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    name: title(),
    include: boolean(outputOnly()),
    cashBalance: money(defaultsTo(0)),
  },
});

export const Holding = model({
  fields: {
    id: identifier(digits()),
    investmentID: reference(digits(), immutable()),
    symbol: text(maxLength(8)),
    acquisitionDate: date(outputOnly(), optional()),
    acquisitionPrice: money(),
    quantity: quantity(),
  },
});

export const Transaction = model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    date: date(),
    description: title(),
    account: accountName(),
    amount: transactionAmount(),
    type: transactionType(optional()),
    category: categoryName(optional()),
    bankID: text(maxLength(128), outputOnly(), optional()),
  },
});

export const ImportedTransaction = model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    date: date(),
    description: title(),
    account: accountName(),
    amount: transactionAmount(),
    bankID: text(maxLength(128)),
  },
});

export const Reminder = model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    description: title(),
    account: accountName(optional()),
    amount: transactionAmount(optional()),
    type: transactionType(optional()),
    category: categoryName(optional()),
    startDate: date(),
    monthsBetween: count(max(24)),
    link: webAddress(maxLength(50), optional()),
  },
});

export const Task = model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    name: title(outputOnly()),
    description: text(maxLength(2048), outputOnly()),
    dueDate: date(outputOnly(), optional()),
    complete: boolean(defaultsTo(false)),
  },
});

export const User = model({
  fields: {
    id: identifier(digits()),
    username: text(minLength(3), maxLength(20)),
    password: text(minLength(8), maxLength(128), inputOnly()),
    firstName: text(maxLength(20), optional()),
    lastName: text(maxLength(20), optional()),
    email: emailAddress(maxLength(50), optional()),
  },
});
