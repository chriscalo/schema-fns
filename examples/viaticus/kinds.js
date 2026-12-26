// The kinds of field that Viaticus has. Each one is defined once, here, and all
// three styles use them.

import { schema, string, number, oneOf } from "#/schema.js";

// What the columns in the database can hold
const LARGEST_WHOLE_NUMBER = 2_147_483_647;
const LARGEST_AMOUNT = 99_999_999_999_999.99;
const LARGEST_TRANSACTION = 9_999_999.99;
const LARGEST_QUANTITY = 9_999_999_999_999.999;

export function wholeNumber() {
  return schema(number.integer(), number.max(LARGEST_WHOLE_NUMBER));
};

export function id() {
  return schema(wholeNumber(), number.positive());
};

export function title() {
  return string.maxLength(191);
};

export function accountName() {
  return string.maxLength(50);
};

export function categoryName() {
  return string.maxLength(50);
};

export function transactionType() {
  return oneOf("-", "+", "0");
};

/** An amount of money, positive or negative. */
export function money() {
  return schema(
    number.decimalPlaces(2),
    number.min(-LARGEST_AMOUNT),
    number.max(LARGEST_AMOUNT),
  );
};

/** The transactions tables hold smaller amounts than the others. */
export function transactionAmount() {
  return schema(
    money(),
    number.min(-LARGEST_TRANSACTION),
    number.max(LARGEST_TRANSACTION),
  );
};

/** How many shares, which can be a fraction. */
export function quantity() {
  return schema(
    number.positive(),
    number.decimalPlaces(3),
    number.max(LARGEST_QUANTITY),
  );
};

export function date() {
  return string.isoDate();
};

export function webAddress() {
  return string.url();
};
