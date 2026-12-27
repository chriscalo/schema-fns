# Every Viaticus model, as classes with field functions

Copied from [`examples/viaticus/models.combined.js`](/examples/viaticus/models.combined.js).

## Account

```javascript
export class Account extends Model {
  id = identifier(digits());
  userID = reference(digits(), outputOnly());
  name = title();
  include = boolean(outputOnly());
  type = choice(["ASSET", "LIABILITY"]);
  institutionID = text(maxLength(32), defaultsTo(""));
  websiteLink = webAddress(maxLength(2048), defaultsTo(""));
};
```

## Expense

```javascript
export class Expense extends Model {
  id = identifier(digits());
  userID = reference(digits(), outputOnly());
  name = title();
  include = boolean(outputOnly());
  movingAverageDays = count(min(1));
};
```

## Goal

```javascript
export class Goal extends Model {
  id = identifier(digits());
  userID = reference(digits(), outputOnly());
  name = title();
  include = boolean(outputOnly());
  startDate = date();
  startAmount = money(min(0), defaultsTo(0));
  targetDate = date();
  targetAmount = money(moreThan(0));
  dailyAmount = money(outputOnly());
  
  endsAfterItStarts = dateOrderRule("startDate", "targetDate");
  targetCoversStart = comparisonRule("startAmount", "<=", "targetAmount");
};
```

## Investment

```javascript
export class Investment extends Model {
  id = identifier(digits());
  userID = reference(digits(), outputOnly());
  name = title();
  include = boolean(outputOnly());
  cashBalance = money(defaultsTo(0));
};
```

## Holding

```javascript
export class Holding extends Model {
  id = identifier(digits());
  investmentID = reference(digits(), immutable());
  symbol = text(minLength(1), maxLength(8));
  acquisitionDate = date(outputOnly(), optional());
  acquisitionPrice = money();
  quantity = quantity();
};
```

## Transaction

```javascript
export class Transaction extends Model {
  id = identifier(digits());
  userID = reference(digits(), outputOnly());
  date = date();
  description = title();
  account = accountName();
  amount = transactionAmount();
  type = transactionType(optional());
  category = categoryName(defaultsTo(""));
  bankID = text(maxLength(128), outputOnly(), optional());
};
```

## ImportedTransaction

```javascript
export class ImportedTransaction extends Model {
  id = identifier(digits());
  userID = reference(digits(), outputOnly());
  date = date();
  description = title();
  account = accountName();
  amount = transactionAmount();
  bankID = text(minLength(1), maxLength(128));
};
```

## Reminder

```javascript
export class Reminder extends Model {
  id = identifier(digits());
  userID = reference(digits(), outputOnly());
  description = title();
  account = accountName(defaultsTo(""));
  amount = transactionAmount(optional());
  type = transactionType(optional());
  category = categoryName(defaultsTo(""));
  startDate = date();
  monthsBetween = count(max(24));
  link = webAddress(maxLength(50), defaultsTo(""));
};
```

## Task

```javascript
export class Task extends Model {
  id = identifier(digits());
  userID = reference(digits(), outputOnly());
  name = title(outputOnly());
  description = text(maxLength(2048), outputOnly());
  dueDate = date(outputOnly(), optional());
  complete = boolean(defaultsTo(false));
};
```

## User

```javascript
export class User extends Model {
  id = identifier(digits());
  username = text(minLength(3), maxLength(20));
  password = text(minLength(8), maxLength(128), inputOnly());
  firstName = text(maxLength(20), defaultsTo(""));
  lastName = text(maxLength(20), defaultsTo(""));
  email = emailAddress(maxLength(50), defaultsTo(""));
};
```
