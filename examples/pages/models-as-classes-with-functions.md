# Every Viaticus model, as classes with field functions

Copied from [`examples/viaticus/models.combined.js`](/examples/viaticus/models.combined.js).

## Account

```javascript
export class Account extends Model {
  static id = identifier();
  static userID = reference(outputOnly());
  static name = title();
  static include = boolean(outputOnly());
  static type = choice(["ASSET", "LIABILITY"]);
  static institutionID = text(maxLength(32), optional());
  static websiteLink = webAddress(maxLength(2048), optional());
};
```

## Expense

```javascript
export class Expense extends Model {
  static id = identifier();
  static userID = reference(outputOnly());
  static name = title();
  static include = boolean(outputOnly());
  static movingAverageDays = count(min(1));
};
```

## Goal

```javascript
export class Goal extends Model {
  static id = identifier();
  static userID = reference(outputOnly());
  static name = title();
  static include = boolean(outputOnly());
  static startDate = date();
  static startAmount = money(min(0), defaultsTo(0));
  static targetDate = date();
  static targetAmount = money(moreThan(0));
  static dailyAmount = money(outputOnly());
  
  static endsAfterItStarts = dateOrderRule("startDate", "targetDate");
  static targetCoversStart = comparisonRule(
    "startAmount",
    "<=",
    "targetAmount",
  );
};
```

## Investment

```javascript
export class Investment extends Model {
  static id = identifier();
  static userID = reference(outputOnly());
  static name = title();
  static include = boolean(outputOnly());
  static cashBalance = money(defaultsTo(0));
};
```

## Holding

```javascript
export class Holding extends Model {
  static id = identifier();
  static investmentID = reference(immutable());
  static symbol = text(maxLength(8));
  static acquisitionDate = date(outputOnly(), optional());
  static acquisitionPrice = money();
  static quantity = quantity();
};
```

## Transaction

```javascript
export class Transaction extends Model {
  static id = identifier();
  static userID = reference(outputOnly());
  static date = date();
  static description = title();
  static account = accountName();
  static amount = transactionAmount();
  static type = transactionType(optional());
  static category = categoryName(optional());
  static bankID = text(maxLength(128), outputOnly(), optional());
};
```

## ImportedTransaction

```javascript
export class ImportedTransaction extends Model {
  static id = identifier();
  static userID = reference(outputOnly());
  static date = date();
  static description = title();
  static account = accountName();
  static amount = transactionAmount();
  static bankID = text(maxLength(128));
};
```

## Reminder

```javascript
export class Reminder extends Model {
  static id = identifier();
  static userID = reference(outputOnly());
  static description = title();
  static account = accountName(optional());
  static amount = transactionAmount(optional());
  static type = transactionType(optional());
  static category = categoryName(optional());
  static startDate = date();
  static monthsBetween = count(max(24));
  static link = webAddress(maxLength(50), optional());
};
```

## Task

```javascript
export class Task extends Model {
  static id = identifier();
  static userID = reference(outputOnly());
  static name = title(outputOnly());
  static description = text(maxLength(2048), outputOnly());
  static dueDate = date(outputOnly(), optional());
  static complete = boolean(defaultsTo(false));
};
```

## User

```javascript
export class User extends Model {
  static id = identifier();
  static username = text(minLength(3), maxLength(20));
  static password = text(minLength(8), maxLength(128), inputOnly());
  static firstName = text(maxLength(20), optional());
  static lastName = text(maxLength(20), optional());
  static email = emailAddress(maxLength(50), optional());
};
```
