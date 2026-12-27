# How a field class works

## Write one

A field class lists its checks. Start from the closest class, and add what's different:

```javascript
export class TitleField extends TextField {
  static checks = [maxLength(191)];
}

export class MoneyField extends NumberField {
  static checks = [
    decimalPlaces(2),
    min(-9_999_999_999_999.99),
    max(9_999_999_999_999.99),
  ];
}
```

A title has `TextField`'s check, that it's text, and then its own.

## Use one

A model can add more checks to one field, and say what a caller can do with it:

```javascript
name = new TitleField();
targetAmount = new MoneyField(min(0));
notes = new TextField(maxLength(1000), optional());
```

Every check runs. `targetAmount` has to pass both `min(-9_999_999_999_999.99)` and `min(0)`, so in effect it can't be negative.

## What a check looks like

`maxLength(191)` is a function that returns a check. Shortened, from `schema.js`:

```javascript
function maxLength(limit) {
  return new Validator((value) => {
    if (value.length > limit) {
      throw new MaximumStringLengthError(…);
    }
  }).withFacts({ maxLength: limit });
}
```

- **JavaScript runs the function,** in a form and in a schema.
- **A database reads the fact,** `{ maxLength: 191 }`, and makes the column `varchar(191)`.

## Write a check

```javascript
function even() {
  return new Validator((value) => {
    if (value % 2 !== 0) throw new ValidationError("Must be even");
  });
}

export class EvenNumberField extends NumberField {
  static checks = [decimalPlaces(0), even()];
}
```

`even()` has no facts, so only JavaScript checks it. A table can't.

## What there is to use

- **Any field:** `optional()`, `defaultsTo(value)`, `outputOnly()`, `immutable()`, `inputOnly()`
- **Text:** `minLength(n)`, `maxLength(n)`
- **IDs:** `digits()`, for one that a database counts up, or `uuid()`, for one that the app makes
- **Numbers:** `min(n)`, `max(n)`, `moreThan(n)`, `decimalPlaces(n)`

A field is required unless it says one of these:

- `defaultsTo("")` for text that can be left empty. Leaving it out, `undefined`, `null`, and `""` all save an empty string.
- `optional()` for a field that can be `null`, when `null` means something, such as a goal that isn't finished yet.

`minLength(1)` is what stops required text from being empty.

## What happens with it

`Model` puts those together for every field, which gives:

- `Goal.createSchema`, `Goal.updateSchema`, `Goal.patchSchema`, and `Goal.outputSchema`
- `Goal.describe()`, the facts as plain data, which forms and tables read
- `Goal.from(record)`, which checks the whole record and then can't be changed

## Rules work the same way

```javascript
export class DateOrderRule extends Rule {
  type = "date";
  operator = "<";
  problem = "must be after";
}

endsAfterItStarts = new DateOrderRule("startDate", "targetDate");
```

The error reads "targetDate must be after startDate", and it belongs to `targetDate`. The table gets `check ("startDate" < "targetDate")`.
