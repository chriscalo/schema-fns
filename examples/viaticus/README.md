# Sharing between models

This is every kind of record that Viaticus saves, ten in all, written in each of the three styles from [the goal example](../goal/README.md).

- [As functions](models.functions.js)
- [As objects](models.object.js)
- [As classes](models.class.js)

The [tests](models.test.js) confirm that all three make the same ten models.

## The rule for sharing

**Every model lists all of its own fields.** Nothing hides which ones it has.

**Kinds of field are shared.** A title is at most 191 characters, in eight models. That's written once, in [`kinds.js`](kinds.js), with everything else that has a meaning of its own: money, a date, an account name, a type of transaction.

```javascript
export function title() {
  return string.maxLength(191);
};

export function id() {
  return schema(wholeNumber(), number.positive());
};
```

Kinds are made from other kinds. An `id()` is a `wholeNumber()` that's also positive.

## Almost the same

A transaction has to have an account and an amount. A reminder has the same two fields, and can leave them out. The difference is the first word on the line, and what's the same is shared:

```javascript
// In TransactionModel
required("account", accountName()),
required("amount", transactionAmount()),

// In ReminderModel
optional("account", accountName()),
optional("amount", transactionAmount()),
```

One more check goes on the end:

```javascript
required("acquisitionPrice", money()),
required("targetAmount", money(), number.positive()),
```

## How the styles compare

- **Functions:** 92 lines for the ten models. Every kind works as it is.
- **Objects:** 114 lines, for the same kinds. The rest is nesting.
- **Classes:** 99 lines, and 51 more for nine field classes that wrap the kinds. A check can only be added to a field if its class has an option for it.

## What's left out

- **A transfer needs a second account.** That rule depends on the type of transaction, and models can't say that yet.
- **Amounts typed as text,** such as "$1,000.00". Viaticus turns them into numbers in its schemas. Here they have to be numbers already.
- **Totals that are worked out for a page,** such as what's left to spend this month. They aren't saved, so they aren't in these models.
