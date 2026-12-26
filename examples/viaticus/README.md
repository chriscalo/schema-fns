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

**As functions,** a shared field is defined once, and each model names the ones it uses. `optional("account")` is the shared field with one thing changed:

```javascript
const transactionFields = sharedFields(
  required("description", title()),
  required("account", accountName()),
  required("amount", transactionAmount()),
  optional("type", transactionType()),
  optional("category", categoryName()),
);

const TransactionModel = model(
  ownedFields("id", "userID"),
  transactionFields("description", "account", "amount", "type", "category"),
  // …
);

const ReminderModel = model(
  ownedFields("id", "userID"),
  transactionFields("description", "type", "category"),
  transactionFields(optional("account"), optional("amount")),
  // …
);
```

Every field a model has shows in the model. Only the checks are somewhere else.

**As objects,** a function returns the group, and takes the difference as an argument. The model spreads the group into its fields, as in `...transactionFields(optional)`. That hides which fields the model has.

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

- **Part of a group.** As functions, a model names only the fields it needs. An imported transaction leaves out `type` and `category`. As objects or classes, that takes another, smaller group.
- **More than one group.** A model can use any number of groups as functions or as objects. A class has one parent, so `type` and `category` are written in both models that have them.
- **The same field twice.** As functions, it's an error. As objects and classes, the last one wins without saying so.
- **A name that's misspelled.** As functions, it's an error that lists the right names.
- **A check used by a class** needs a field class around it. This has nine of them.

## Totals

The ten models have 70 fields between them.

- **Functions:** 42 fields defined, in 86 lines
- **Objects:** 42 fields defined, in 114 lines
- **Classes:** 46 fields defined, in 132 lines

## What's left out

- **A transfer needs a second account.** That rule depends on the type of transaction, and models can't say that yet.
- **Amounts typed as text,** such as "$1,000.00". Viaticus turns them into numbers in its schemas. Here they have to be numbers already.
- **Totals that are worked out for a page,** such as what's left to spend this month. They aren't saved, so they aren't in these models.
