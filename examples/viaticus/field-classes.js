// The kinds of field that Viaticus has, as classes. Each one adds its checks to
// the ones that its parent has.

import {
  TextField, NumberField, ChoiceField, maxLength, min, max, moreThan,
  decimalPlaces,
} from "#/model.js";
import {
  LARGEST_WHOLE_NUMBER, LARGEST_AMOUNT, LARGEST_TRANSACTION, LARGEST_QUANTITY,
} from "./kinds.js";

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
