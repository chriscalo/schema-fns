# The kinds of field that models share

Copied from [`examples/viaticus/kinds.js`](/examples/viaticus/kinds.js).

## The largest values

```javascript
// What the columns in the database can hold
const LARGEST_WHOLE_NUMBER = 2_147_483_647;
const LARGEST_AMOUNT = 99_999_999_999_999.99;
const LARGEST_TRANSACTION = 9_999_999.99;
const LARGEST_QUANTITY = 9_999_999_999_999.999;
```

## `wholeNumber()`

```javascript
export function wholeNumber() {
  return schema(number.integer(), number.max(LARGEST_WHOLE_NUMBER));
};
```

## `id()`

```javascript
export function id() {
  return schema(wholeNumber(), number.positive());
};
```

## `title()`

```javascript
export function title() {
  return string.maxLength(191);
};
```

## `accountName()`

```javascript
export function accountName() {
  return string.maxLength(50);
};
```

## `categoryName()`

```javascript
export function categoryName() {
  return string.maxLength(50);
};
```

## `transactionType()`

```javascript
export function transactionType() {
  return oneOf("-", "+", "0");
};
```

## `money()`

```javascript
/** An amount of money, positive or negative. */
export function money() {
  return schema(
    number.decimalPlaces(2),
    number.min(-LARGEST_AMOUNT),
    number.max(LARGEST_AMOUNT),
  );
};
```

## `transactionAmount()`

```javascript
/** The transactions tables hold smaller amounts than the others. */
export function transactionAmount() {
  return schema(
    money(),
    number.min(-LARGEST_TRANSACTION),
    number.max(LARGEST_TRANSACTION),
  );
};
```

## `quantity()`

```javascript
/** How many shares, which can be a fraction. */
export function quantity() {
  return schema(
    number.positive(),
    number.decimalPlaces(3),
    number.max(LARGEST_QUANTITY),
  );
};
```

## `date()`

```javascript
export function date() {
  return string.isoDate();
};
```

## `webAddress()`

```javascript
export function webAddress() {
  return string.url();
};
```
