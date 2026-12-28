// Changes to a model that a migration has to get right. The tests run each
// one on real databases, and make-pages.js shows the SQL for each one.

import {
  model, identifier, digits, text, date, optional, outputOnly, defaultsTo,
  maxLength, min, choice, dateOrderRule,
} from "#/model.js";
import { fromField } from "#/migrations.js";
import { count, money, title } from "#/examples/viaticus/kinds.js";

export const addTextField = {
  before: model({
    fields: { id: identifier(digits()), name: title() },
  }),
  after: model({
    fields: {
      id: identifier(digits()),
      name: title(),
      notes: text(maxLength(1000), defaultsTo("")),
    },
  }),
  rows: [{ name: "Boat" }],
  expected: [{ name: "Boat", notes: "" }],
};

export const addRequiredField = {
  before: model({
    fields: { id: identifier(digits()), name: title() },
  }),
  after: model({
    fields: {
      id: identifier(digits()),
      name: title(),
      priority: count(min(1)),
    },
  }),
  answer: { fill: { "Goal.priority": 3 } },
  rows: [{ name: "Boat" }, { name: "Roof" }],
  expected: [{ name: "Boat", priority: 3 }, { name: "Roof", priority: 3 }],
};

export const addOptionalField = {
  before: model({
    fields: { id: identifier(digits()), name: title() },
  }),
  after: model({
    fields: {
      id: identifier(digits()),
      name: title(),
      finishedOn: date(optional()),
    },
  }),
  rows: [{ name: "Boat" }],
  expected: [{ name: "Boat", finishedOn: null }],
};

export const addFieldWithDefault = {
  before: model({
    fields: { id: identifier(digits()), name: title() },
  }),
  after: model({
    fields: {
      id: identifier(digits()),
      name: title(),
      startAmount: money(min(0), defaultsTo(0)),
    },
  }),
  rows: [{ name: "Boat" }],
  expected: [{ name: "Boat", startAmount: 0 }],
};

export const renameField = {
  before: model({
    fields: { id: identifier(digits()), name: title(), amount: money(min(0)) },
  }),
  after: model({
    fields: {
      id: identifier(digits()),
      name: title(),
      targetAmount: money(min(0)),
    },
  }),
  answer: { renamed: { "Goal.amount": "targetAmount" } },
  rows: [{ name: "Boat", amount: 5000 }],
  expected: [{ name: "Boat", targetAmount: 5000 }],
};

export const lowerLimit = {
  before: model({
    fields: { id: identifier(digits()), name: title() },
  }),
  after: model({
    fields: { id: identifier(digits()), name: title(maxLength(20)) },
  }),
  rows: [{ name: "Boat" }, { name: "A new roof for the garage" }],
  toFix: [{ problem: "Goal.name is longer than 20", id: "2" }],
  fix: { name: "New garage roof" },
  expected: [{ name: "Boat" }, { name: "New garage roof" }],
};

export const requireField = {
  before: model({
    fields: {
      id: identifier(digits()),
      name: title(),
      notes: text(maxLength(1000), optional()),
    },
  }),
  after: model({
    fields: {
      id: identifier(digits()),
      name: title(),
      notes: text(maxLength(1000)),
    },
  }),
  answer: { fill: { "Goal.notes": "None yet" } },
  rows: [{ name: "Boat", notes: null }, { name: "Roof", notes: "Leaks" }],
  expected: [
    { name: "Boat", notes: "None yet" },
    { name: "Roof", notes: "Leaks" },
  ],
};

export const deleteField = {
  before: model({
    fields: {
      id: identifier(digits()),
      name: title(),
      color: choice(["red", "blue"], optional()),
    },
  }),
  after: model({
    fields: { id: identifier(digits()), name: title() },
  }),
  answer: { deleted: ["Goal.color"] },
  rows: [{ name: "Boat", color: "blue" }],
  expected: [{ name: "Boat" }],
};

export const addRule = {
  before: model({
    fields: {
      id: identifier(digits()),
      startDate: date(),
      targetDate: date(),
    },
  }),
  after: model({
    fields: {
      id: identifier(digits()),
      startDate: date(),
      targetDate: date(),
    },
    rules: {
      endsAfterItStarts: dateOrderRule("startDate", "targetDate"),
    },
  }),
  rows: [
    { startDate: "2027-01-01", targetDate: "2027-12-31" },
    { startDate: "2027-01-01", targetDate: "2026-12-31" },
  ],
  toFix: [{ problem: "Goal breaks endsAfterItStarts", id: "2" }],
  fix: { targetDate: "2028-12-31" },
  expected: [
    { startDate: "2027-01-01", targetDate: "2027-12-31" },
    { startDate: "2027-01-01", targetDate: "2028-12-31" },
  ],
};

export const replaceField = {
  before: model({
    fields: {
      id: identifier(digits()),
      name: title(),
      yearlyAmount: money(min(0)),
    },
  }),
  after: model({
    fields: {
      id: identifier(digits()),
      name: title(),
      monthlyAmount: money(min(0)),
    },
  }),
  answer: {
    deleted: ["Goal.yearlyAmount"],
    fill: {
      "Goal.monthlyAmount": fromField("yearlyAmount", (amount) => {
        return `round(${amount} / 12, 2)`;
      }),
    },
  },
  rows: [{ name: "Boat", yearlyAmount: 1000 }],
  expected: [{ name: "Boat", monthlyAmount: 83.33 }],
};

export const severalChanges = {
  before: model({
    fields: {
      id: identifier(digits()),
      title: title(),
      begins: date(),
      ends: date(),
      amount: money(min(0)),
      color: choice(["red", "blue"], optional()),
    },
    rules: { endsAfterItStarts: dateOrderRule("begins", "ends") },
  }),
  after: model({
    fields: {
      id: identifier(digits()),
      name: title(maxLength(100)),
      startDate: date(),
      targetDate: date(),
      targetAmount: money(min(0)),
      createdOn: date(outputOnly()),
    },
    rules: { endsAfterItStarts: dateOrderRule("startDate", "targetDate") },
  }),
  answer: {
    renamed: {
      "Goal.title": "name",
      "Goal.begins": "startDate",
      "Goal.ends": "targetDate",
      "Goal.amount": "targetAmount",
    },
    deleted: ["Goal.color"],
    fill: { "Goal.createdOn": fromField("begins", (begins) => begins) },
  },
  rows: [{
    title: "Boat",
    begins: "2027-01-01",
    ends: "2027-12-31",
    amount: 5000.25,
    color: "red",
  }],
  expected: [{
    name: "Boat",
    startDate: "2027-01-01",
    targetDate: "2027-12-31",
    targetAmount: 5000.25,
    createdOn: "2027-01-01",
  }],
};
