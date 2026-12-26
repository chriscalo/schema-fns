// The kinds of field that Viaticus has, as classes.

import { TextField, NumberField, ChoiceField } from "#/model.js";
import {
  LARGEST_WHOLE_NUMBER, LARGEST_AMOUNT, LARGEST_TRANSACTION, LARGEST_QUANTITY,
} from "./kinds.js";

export class TitleField extends TextField {
  maxLength = 191;
};

export class AccountNameField extends TextField {
  maxLength = 50;
};

export class CategoryNameField extends TextField {
  maxLength = 50;
};

export class TransactionTypeField extends ChoiceField {
  choices = ["-", "+", "0"];
};

/** A whole number of things, such as days. */
export class CountField extends NumberField {
  decimalPlaces = 0;
  min = 0;
  max = LARGEST_WHOLE_NUMBER;
};

/** The ID of some other record. */
export class ReferenceField extends CountField {
  min = 1;
};

/** An amount of money, positive or negative. */
export class MoneyField extends NumberField {
  decimalPlaces = 2;
  min = -LARGEST_AMOUNT;
  max = LARGEST_AMOUNT;
};

/** The transactions tables hold smaller amounts than the others. */
export class TransactionAmountField extends MoneyField {
  min = -LARGEST_TRANSACTION;
  max = LARGEST_TRANSACTION;
};

/** How many shares, which can be a fraction. */
export class QuantityField extends NumberField {
  decimalPlaces = 3;
  moreThan = 0;
  max = LARGEST_QUANTITY;
};
