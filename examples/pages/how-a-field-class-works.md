# How a field class works

## Write one

A field class is a list of settings. Start from the closest one and change what's different:

```javascript
export class TitleField extends TextField {
  maxLength = 191;
}

export class MoneyField extends NumberField {
  decimalPlaces = 2;
  min = -9_999_999_999_999.99;
  max = 9_999_999_999_999.99;
}
```

## Use one

A model can change any setting for one field:

```javascript
name: new TitleField(),
targetAmount: new MoneyField({ min: 0 }),
```

`targetAmount` starts with `NumberField`'s settings, `MoneyField` changes three of them, and this model changes `min` once more. The last one wins. A setting that doesn't exist, such as `maxLenght`, is an error.

## Add a check that isn't a setting

Write a `check()` method that throws when a value is wrong:

```javascript
export class EvenNumberField extends NumberField {
  decimalPlaces = 0;
  
  check(value) {
    if (value % 2 !== 0) throw new ValidationError("Must be even");
  }
}
```

It runs after the checks for the settings, so `value` is already a whole number. It isn't called for an empty value. A form and a schema both use it. A table can't, since it's JavaScript.

## The settings

- Every field: `optional`, `default`, `outputOnly`, `immutable`, `inputOnly`
- `TextField`: `minLength`, `maxLength`
- `NumberField`: `min`, `max`, `moreThan`, `decimalPlaces`
- `ChoiceField`: `choices`

A field is required unless it says `optional` or has a `default`.

## What happens with it

A field class doesn't check anything itself. Its settings become the same schema functions that are already in this repo:

```javascript
new TitleField({ optional: true })

// becomes
schema(string(), string.maxLength(191), optional())
```

`Model` puts those together for every field, which gives:

- `Goal.createSchema`, `Goal.updateSchema`, `Goal.patchSchema`, and `Goal.outputSchema`
- `Goal.description`, the settings as plain data, which forms and tables read
- `new Goal(record)`, which checks the whole record and then can't be changed

## Rules work the same way

```javascript
export class DateOrderRule extends Rule {
  type = "date";
  operator = "<";
  problem = "must be after";
}

endsAfterItStarts: new DateOrderRule("startDate", "targetDate"),
```

The error reads "targetDate must be after startDate", and it belongs to `targetDate`. The table gets `check ("startDate" < "targetDate")`.
