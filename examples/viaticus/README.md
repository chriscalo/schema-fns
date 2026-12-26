# Sharing between models

Models have a lot in common, and most of it is almost the same but not quite. This is every kind of record that Viaticus saves, ten in all, written in each of the three styles from [the goal example](../goal/README.md). The question is how much has to be written again when something is only a little different.

- [As functions](models.functions.js)
- [As objects](models.object.js)
- [As classes](models.class.js)

All three share the same [checks](checks.js), and make the same ten models. The [tests](models.test.js) confirm that.

## What Viaticus models share

- **A check:** a title is at most 191 characters, in eight models.
- **A group of fields:** accounts, expenses, goals, and investments all have an ID, a user, a name, and whether they're included in totals.
- **A group inside a group:** transactions and tasks share only the ID and the user.
- **A group with a difference in it:** a transaction has to have an account and an amount. A reminder has the same two fields, and can leave them out.
- **Part of a group:** an imported transaction has no type or category.

## A group with a difference in it

This is where the styles come apart.

**As functions,** the difference is passed in. `required` and `optional` are functions, so the group can take either one:

```javascript
function transactionFields(kind) {
  return [
    ...ownedFields(),
    required("description", title()),
    kind("account", accountName()),
    kind("amount", transactionAmount()),
  ];
}

const TransactionModel = model(
  ...transactionFields(required),
  // …
);

const ReminderModel = model(
  ...transactionFields(optional),
  // …
);
```

**As objects,** the same thing works, because the values in the object are the same functions.

**As classes,** a parent can't be told about the difference, so the fields are written again:

```javascript
class TransactionBaseModel extends OwnedModel {
  description = new TitleField();
  account = new AccountNameField();
  amount = new TransactionAmountField();
}

class ReminderModel extends TransactionBaseModel {
  account = new AccountNameField({ optional: true });
  amount = new TransactionAmountField({ optional: true });
  // …
}
```

A function that makes a class would avoid that, but then the sharing is done by functions again.

## Other differences

- **More than one group.** A model can use any number of groups as functions or as objects. A class has one parent, so `type` and `category` are written in both models that have them.
- **A group with a rule in it,** such as two dates that have to be in order. As functions, the fields and the rule are in one list. As an object, they're in two places, so using the group takes two steps.
- **The same field twice.** As functions, it's an error. As objects and classes, the last one wins without saying so.
- **A check used by a class** needs a field class around it. This has nine of them.

## Totals

The ten models have 70 fields between them.

- **Functions:** 42 fields written, in 92 lines
- **Objects:** 42 fields written, in 114 lines
- **Classes:** 46 fields written, in 132 lines

## What's left out

- **A transfer needs a second account.** That rule depends on the type of transaction, and models can't say that yet.
- **Amounts typed as text,** such as "$1,000.00". Viaticus turns them into numbers in its schemas. Here they have to be numbers already.
- **Totals that are worked out for a page,** such as what's left to spend this month. They aren't saved, so they aren't in these models.
