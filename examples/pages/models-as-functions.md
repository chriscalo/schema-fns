# Every Viaticus model: as functions

Copied from [`examples/viaticus/models.functions.js`](/examples/viaticus/models.functions.js).

## Account

```javascript
export const AccountModel = model(
  identifier("id"),
  outputOnly("userID", id()),
  required("name", title()),
  outputOnly("include", type(Boolean)),
  required("type", oneOf("ASSET", "LIABILITY")),
  optional("institutionID", string.maxLength(32)),
  optional("websiteLink", webAddress(), string.maxLength(2048)),
);
```

## Expense

```javascript
export const ExpenseModel = model(
  identifier("id"),
  outputOnly("userID", id()),
  required("name", title()),
  outputOnly("include", type(Boolean)),
  required("movingAverageDays", wholeNumber(), number.min(1)),
);
```

## Goal

```javascript
export const GoalModel = model(
  identifier("id"),
  outputOnly("userID", id()),
  required("name", title()),
  outputOnly("include", type(Boolean)),
  required("startDate", date()),
  optional("startAmount", defaultsTo(0), money(), number.min(0)),
  required("targetDate", date()),
  required("targetAmount", money(), number.positive()),
  outputOnly("dailyAmount", money()),
  
  datesInOrder("startDate", "targetDate"),
  increasingOrEqual("startAmount", "targetAmount"),
);
```

## Investment

```javascript
export const InvestmentModel = model(
  identifier("id"),
  outputOnly("userID", id()),
  required("name", title()),
  outputOnly("include", type(Boolean)),
  optional("cashBalance", defaultsTo(0), money()),
);
```

## Holding

```javascript
export const HoldingModel = model(
  identifier("id"),
  required("investmentID", immutable(), id()),
  required("symbol", string.maxLength(8)),
  outputOnly("acquisitionDate", optional(), date()),
  required("acquisitionPrice", money()),
  required("quantity", quantity()),
);
```

## Transaction

```javascript
export const TransactionModel = model(
  identifier("id"),
  outputOnly("userID", id()),
  required("date", date()),
  required("description", title()),
  required("account", accountName()),
  required("amount", transactionAmount()),
  optional("type", transactionType()),
  optional("category", categoryName()),
  outputOnly("bankID", optional(), string.maxLength(128)),
);
```

## Imported Transaction

```javascript
export const ImportedTransactionModel = model(
  identifier("id"),
  outputOnly("userID", id()),
  required("date", date()),
  required("description", title()),
  required("account", accountName()),
  required("amount", transactionAmount()),
  required("bankID", string.maxLength(128)),
);
```

## Reminder

```javascript
export const ReminderModel = model(
  identifier("id"),
  outputOnly("userID", id()),
  required("description", title()),
  optional("account", accountName()),
  optional("amount", transactionAmount()),
  optional("type", transactionType()),
  optional("category", categoryName()),
  required("startDate", date()),
  required("monthsBetween", wholeNumber(), number.min(0), number.max(24)),
  optional("link", webAddress(), string.maxLength(50)),
);
```

## Task

```javascript
export const TaskModel = model(
  identifier("id"),
  outputOnly("userID", id()),
  outputOnly("name", title()),
  outputOnly("description", string.maxLength(2048)),
  outputOnly("dueDate", optional(), date()),
  optional("complete", defaultsTo(false), type(Boolean)),
);
```

## User

```javascript
export const UserModel = model(
  identifier("id"),
  required("username", string.minLength(3), string.maxLength(20)),
  required("password", inputOnly(), string.minLength(8), string.maxLength(128)),
  optional("firstName", string.maxLength(20)),
  optional("lastName", string.maxLength(20)),
  optional("email", string.email(), string.maxLength(50)),
);
```
