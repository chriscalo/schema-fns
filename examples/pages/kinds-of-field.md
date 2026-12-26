# The kinds of field that Viaticus models share

## As functions

Copied from [`examples/viaticus/kinds.js`](/examples/viaticus/kinds.js).

```javascript
// The kinds of field that Viaticus has, made from the ones in model.js.

// JavaScript can't hold every cent in an amount much larger than this.
export const LARGEST_AMOUNT = 9_999_999_999_999.99;

// What the columns in the database can hold
export const LARGEST_WHOLE_NUMBER = 2_147_483_647;
export const LARGEST_TRANSACTION = 9_999_999.99;
export const LARGEST_QUANTITY = 9_999_999_999_999.999;

export const title = kind(text(), maxLength(191));
export const accountName = kind(text(), maxLength(50));
export const categoryName = kind(text(), maxLength(50));
export const transactionType = kind(choice(["-", "+", "0"]));

/** A whole number of things, such as days. */
export const count = kind(wholeNumber(), min(0), max(LARGEST_WHOLE_NUMBER));

/** The ID of some other record. */
export const reference = kind(count(), min(1));

/** An amount of money, positive or negative. */
export const money = kind(
  decimal(),
  decimalPlaces(2),
  min(-LARGEST_AMOUNT),
  max(LARGEST_AMOUNT),
);

/** The transactions tables hold smaller amounts than the others. */
export const transactionAmount = kind(
  money(),
  min(-LARGEST_TRANSACTION),
  max(LARGEST_TRANSACTION),
);

/** How many shares, which can be a fraction. */
export const quantity = kind(
  decimal(),
  decimalPlaces(3),
  moreThan(0),
  max(LARGEST_QUANTITY),
);
```

## As classes

Copied from [`examples/viaticus/field-classes.js`](/examples/viaticus/field-classes.js).

```javascript
// The kinds of field that Viaticus has, as classes. Each one adds its checks to
// the ones that its parent has.

export class TitleField extends TextField {
  static checks = [maxLength(191)];
};

export class AccountNameField extends TextField {
  static checks = [maxLength(50)];
};

export class CategoryNameField extends TextField {
  static checks = [maxLength(50)];
};

export class TransactionTypeField extends ChoiceField {
  constructor(...checks) {
    super(["-", "+", "0"], ...checks);
  }
};

/** A whole number of things, such as days. */
export class CountField extends NumberField {
  static checks = [decimalPlaces(0), min(0), max(LARGEST_WHOLE_NUMBER)];
};

/** The ID of some other record. */
export class ReferenceField extends CountField {
  static checks = [min(1)];
};

/** An amount of money, positive or negative. */
export class MoneyField extends NumberField {
  static checks = [
    decimalPlaces(2),
    min(-LARGEST_AMOUNT),
    max(LARGEST_AMOUNT),
  ];
};

/** The transactions tables hold smaller amounts than the others. */
export class TransactionAmountField extends MoneyField {
  static checks = [min(-LARGEST_TRANSACTION), max(LARGEST_TRANSACTION)];
};

/** How many shares, which can be a fraction. */
export class QuantityField extends NumberField {
  static checks = [decimalPlaces(3), moreThan(0), max(LARGEST_QUANTITY)];
};
```
