// Every Viaticus model, written as classes with a class for each kind of field.

import {
  Model, IdentifierField, TextField, WebAddressField, EmailAddressField,
  DateField, BooleanField, ChoiceField, DateOrderRule, ComparisonRule,
} from "#/model.js";
import {
  TitleField, AccountNameField, CategoryNameField, TransactionTypeField,
  CountField, ReferenceField, MoneyField, TransactionAmountField,
  QuantityField,
} from "./field-classes.js";

export class Account extends Model {
  static fields = {
    id: new IdentifierField(),
    userID: new ReferenceField({ outputOnly: true }),
    name: new TitleField(),
    include: new BooleanField({ outputOnly: true }),
    type: new ChoiceField({ choices: ["ASSET", "LIABILITY"] }),
    institutionID: new TextField({ maxLength: 32, optional: true }),
    websiteLink: new WebAddressField({ maxLength: 2048, optional: true }),
  };
};

export class Expense extends Model {
  static fields = {
    id: new IdentifierField(),
    userID: new ReferenceField({ outputOnly: true }),
    name: new TitleField(),
    include: new BooleanField({ outputOnly: true }),
    movingAverageDays: new CountField({ min: 1 }),
  };
};

export class Goal extends Model {
  static fields = {
    id: new IdentifierField(),
    userID: new ReferenceField({ outputOnly: true }),
    name: new TitleField(),
    include: new BooleanField({ outputOnly: true }),
    startDate: new DateField(),
    startAmount: new MoneyField({ min: 0, default: 0 }),
    targetDate: new DateField(),
    targetAmount: new MoneyField({ moreThan: 0 }),
    dailyAmount: new MoneyField({ outputOnly: true }),
  };
  
  static rules = {
    endsAfterItStarts: new DateOrderRule("startDate", "targetDate"),
    targetCoversStart: new ComparisonRule("startAmount", "<=", "targetAmount"),
  };
};

export class Investment extends Model {
  static fields = {
    id: new IdentifierField(),
    userID: new ReferenceField({ outputOnly: true }),
    name: new TitleField(),
    include: new BooleanField({ outputOnly: true }),
    cashBalance: new MoneyField({ default: 0 }),
  };
};

export class Holding extends Model {
  static fields = {
    id: new IdentifierField(),
    investmentID: new ReferenceField({ immutable: true }),
    symbol: new TextField({ maxLength: 8 }),
    acquisitionDate: new DateField({ outputOnly: true, optional: true }),
    acquisitionPrice: new MoneyField(),
    quantity: new QuantityField(),
  };
};

export class Transaction extends Model {
  static fields = {
    id: new IdentifierField(),
    userID: new ReferenceField({ outputOnly: true }),
    date: new DateField(),
    description: new TitleField(),
    account: new AccountNameField(),
    amount: new TransactionAmountField(),
    type: new TransactionTypeField({ optional: true }),
    category: new CategoryNameField({ optional: true }),
    bankID: new TextField({ maxLength: 128, outputOnly: true, optional: true }),
  };
};

export class ImportedTransaction extends Model {
  static fields = {
    id: new IdentifierField(),
    userID: new ReferenceField({ outputOnly: true }),
    date: new DateField(),
    description: new TitleField(),
    account: new AccountNameField(),
    amount: new TransactionAmountField(),
    bankID: new TextField({ maxLength: 128 }),
  };
};

export class Reminder extends Model {
  static fields = {
    id: new IdentifierField(),
    userID: new ReferenceField({ outputOnly: true }),
    description: new TitleField(),
    account: new AccountNameField({ optional: true }),
    amount: new TransactionAmountField({ optional: true }),
    type: new TransactionTypeField({ optional: true }),
    category: new CategoryNameField({ optional: true }),
    startDate: new DateField(),
    monthsBetween: new CountField({ max: 24 }),
    link: new WebAddressField({ maxLength: 50, optional: true }),
  };
};

export class Task extends Model {
  static fields = {
    id: new IdentifierField(),
    userID: new ReferenceField({ outputOnly: true }),
    name: new TitleField({ outputOnly: true }),
    description: new TextField({ maxLength: 2048, outputOnly: true }),
    dueDate: new DateField({ outputOnly: true, optional: true }),
    complete: new BooleanField({ default: false }),
  };
};

export class User extends Model {
  static fields = {
    id: new IdentifierField(),
    username: new TextField({ minLength: 3, maxLength: 20 }),
    password: new TextField({ minLength: 8, maxLength: 128, inputOnly: true }),
    firstName: new TextField({ maxLength: 20, optional: true }),
    lastName: new TextField({ maxLength: 20, optional: true }),
    email: new EmailAddressField({ maxLength: 50, optional: true }),
  };
};
