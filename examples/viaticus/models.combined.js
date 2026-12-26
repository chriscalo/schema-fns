// Every Viaticus model, written as classes that use the kinds of field.

import {
  Model, identifier, text, date, boolean, choice, webAddress, emailAddress,
  optional, outputOnly, immutable, inputOnly, defaultsTo, minLength, maxLength,
  min, max, moreThan, dateOrderRule, comparisonRule,
} from "#/model.js";
import {
  title, accountName, categoryName, transactionType, count, reference, money,
  transactionAmount, quantity,
} from "./kinds.js";

export class Account extends Model {
  static fields = {
    id: identifier(),
    userID: reference(outputOnly()),
    name: title(),
    include: boolean(outputOnly()),
    type: choice(["ASSET", "LIABILITY"]),
    institutionID: text(maxLength(32), optional()),
    websiteLink: webAddress(maxLength(2048), optional()),
  };
};

export class Expense extends Model {
  static fields = {
    id: identifier(),
    userID: reference(outputOnly()),
    name: title(),
    include: boolean(outputOnly()),
    movingAverageDays: count(min(1)),
  };
};

export class Goal extends Model {
  static fields = {
    id: identifier(),
    userID: reference(outputOnly()),
    name: title(),
    include: boolean(outputOnly()),
    startDate: date(),
    startAmount: money(min(0), defaultsTo(0)),
    targetDate: date(),
    targetAmount: money(moreThan(0)),
    dailyAmount: money(outputOnly()),
  };
  
  static rules = {
    endsAfterItStarts: dateOrderRule("startDate", "targetDate"),
    targetCoversStart: comparisonRule("startAmount", "<=", "targetAmount"),
  };
};

export class Investment extends Model {
  static fields = {
    id: identifier(),
    userID: reference(outputOnly()),
    name: title(),
    include: boolean(outputOnly()),
    cashBalance: money(defaultsTo(0)),
  };
};

export class Holding extends Model {
  static fields = {
    id: identifier(),
    investmentID: reference(immutable()),
    symbol: text(maxLength(8)),
    acquisitionDate: date(outputOnly(), optional()),
    acquisitionPrice: money(),
    quantity: quantity(),
  };
};

export class Transaction extends Model {
  static fields = {
    id: identifier(),
    userID: reference(outputOnly()),
    date: date(),
    description: title(),
    account: accountName(),
    amount: transactionAmount(),
    type: transactionType(optional()),
    category: categoryName(optional()),
    bankID: text(maxLength(128), outputOnly(), optional()),
  };
};

export class ImportedTransaction extends Model {
  static fields = {
    id: identifier(),
    userID: reference(outputOnly()),
    date: date(),
    description: title(),
    account: accountName(),
    amount: transactionAmount(),
    bankID: text(maxLength(128)),
  };
};

export class Reminder extends Model {
  static fields = {
    id: identifier(),
    userID: reference(outputOnly()),
    description: title(),
    account: accountName(optional()),
    amount: transactionAmount(optional()),
    type: transactionType(optional()),
    category: categoryName(optional()),
    startDate: date(),
    monthsBetween: count(max(24)),
    link: webAddress(maxLength(50), optional()),
  };
};

export class Task extends Model {
  static fields = {
    id: identifier(),
    userID: reference(outputOnly()),
    name: title(outputOnly()),
    description: text(maxLength(2048), outputOnly()),
    dueDate: date(outputOnly(), optional()),
    complete: boolean(defaultsTo(false)),
  };
};

export class User extends Model {
  static fields = {
    id: identifier(),
    username: text(minLength(3), maxLength(20)),
    password: text(minLength(8), maxLength(128), inputOnly()),
    firstName: text(maxLength(20), optional()),
    lastName: text(maxLength(20), optional()),
    email: emailAddress(maxLength(50), optional()),
  };
};
