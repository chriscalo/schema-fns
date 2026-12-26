import { schema, number } from "#/schema.js";

const LARGEST_AMOUNT = 99_999_999_999_999.99;

export function money() {
  return schema(
    number.nonNegative(),
    number.max(LARGEST_AMOUNT),
    number.decimalPlaces(2),
  );
};

/** The ID of some other record, such as the account a goal belongs to. */
export function id() {
  return schema(
    number.integer(),
    number.positive(),
    number.max(Number.MAX_SAFE_INTEGER),
  );
};
