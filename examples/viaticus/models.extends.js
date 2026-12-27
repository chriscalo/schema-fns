// Every Viaticus model, written as classes that extend model().

import {
  model, identifier, reference, digits, text, date, boolean, choice, webAddress,
  emailAddress, optional, outputOnly, immutable, inputOnly, defaultsTo,
  minLength, maxLength, min, max, moreThan, dateOrderRule, comparisonRule,
} from "#/model.js";
import {
  title, accountName, categoryName, transactionType, count, money,
  transactionAmount, quantity,
} from "./kinds.js";

export class Account extends model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    name: title(),
    include: boolean(outputOnly()),
    type: choice(["ASSET", "LIABILITY"]),
    institutionID: text(maxLength(32), defaultsTo("")),
    websiteLink: webAddress(maxLength(2048), defaultsTo("")),
  },
}) {};

export class Expense extends model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    name: title(),
    include: boolean(outputOnly()),
    movingAverageDays: count(min(1)),
  },
}) {};

export class Goal extends model({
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
}) {};

export class Investment extends model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    name: title(),
    include: boolean(outputOnly()),
    cashBalance: money(defaultsTo(0)),
  },
}) {};

export class Holding extends model({
  fields: {
    id: identifier(digits()),
    investmentID: reference(digits(), immutable()),
    symbol: text(minLength(1), maxLength(8)),
    acquisitionDate: date(outputOnly(), optional()),
    acquisitionPrice: money(),
    quantity: quantity(),
  },
}) {};

export class Transaction extends model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    date: date(),
    description: title(),
    account: accountName(),
    amount: transactionAmount(),
    type: transactionType(optional()),
    category: categoryName(defaultsTo("")),
    bankID: text(maxLength(128), outputOnly(), optional()),
  },
}) {};

export class ImportedTransaction extends model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    date: date(),
    description: title(),
    account: accountName(),
    amount: transactionAmount(),
    bankID: text(minLength(1), maxLength(128)),
  },
}) {};

export class Reminder extends model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    description: title(),
    account: accountName(defaultsTo("")),
    amount: transactionAmount(optional()),
    type: transactionType(optional()),
    category: categoryName(defaultsTo("")),
    startDate: date(),
    monthsBetween: count(max(24)),
    link: webAddress(maxLength(50), defaultsTo("")),
  },
}) {};

export class Task extends model({
  fields: {
    id: identifier(digits()),
    userID: reference(digits(), outputOnly()),
    name: title(outputOnly()),
    description: text(maxLength(2048), outputOnly()),
    dueDate: date(outputOnly(), optional()),
    complete: boolean(defaultsTo(false)),
  },
}) {};

export class User extends model({
  fields: {
    id: identifier(digits()),
    username: text(minLength(3), maxLength(20)),
    password: text(minLength(8), maxLength(128), inputOnly()),
    firstName: text(maxLength(20), defaultsTo("")),
    lastName: text(maxLength(20), defaultsTo("")),
    email: emailAddress(maxLength(50), defaultsTo("")),
  },
}) {};
