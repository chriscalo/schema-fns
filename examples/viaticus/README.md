# Sharing between models

This is every kind of record that Viaticus saves, ten in all, written in each style.

- [As functions](../pages/models-as-functions.md)
- [As objects](../pages/models-as-objects.md)
- [As classes with field classes](../pages/models-as-classes.md)
- [As classes that extend `model()`](../pages/models-as-classes-that-extend.md)
- [As classes with field functions](../pages/models-as-classes-with-functions.md)

The [tests](models.test.js) confirm that they all make the same ten models.

## The rule for sharing

**Every model lists all of its own fields.** Nothing hides which ones it has.

**Kinds of field are shared.** A title is at most 191 characters, in eight models. That's written once, with everything else that has a meaning of its own: money, an account name, a type of transaction. See [the kinds of field](../pages/kinds-of-field.md).

```javascript
export const title = kind(text(), minLength(1), maxLength(191));
```

```javascript
export class TitleField extends TextField {
  static checks = [minLength(1), maxLength(191)];
}
```

## Almost the same

A transaction has to have an account and an amount. A reminder has the same two fields, and can leave them out:

```javascript
// In Transaction
account = accountName();
amount = transactionAmount();

// In Reminder
account = accountName(defaultsTo(""));
amount = transactionAmount(optional());
```

## What's left out

- **A transfer needs a second account.** That rule depends on the type of transaction, and models can't say that yet.
- **Amounts typed as text,** such as "$1,000.00". Viaticus turns them into numbers in its schemas. Here they have to be numbers already.
- **Totals that are worked out for a page,** such as what's left to spend this month. They aren't saved, so they aren't in these models.
