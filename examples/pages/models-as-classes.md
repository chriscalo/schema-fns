# Every Viaticus model, as classes with field classes

Copied from [`examples/viaticus/models.class.js`](/examples/viaticus/models.class.js).

## Account

```javascript
export class Account extends Model {
  static id = new IdentifierField();
  static userID = new ReferenceField(outputOnly());
  static name = new TitleField();
  static include = new BooleanField(outputOnly());
  static type = new ChoiceField(["ASSET", "LIABILITY"]);
  static institutionID = new TextField(maxLength(32), optional());
  static websiteLink = new WebAddressField(maxLength(2048), optional());
};
```

## Expense

```javascript
export class Expense extends Model {
  static id = new IdentifierField();
  static userID = new ReferenceField(outputOnly());
  static name = new TitleField();
  static include = new BooleanField(outputOnly());
  static movingAverageDays = new CountField(min(1));
};
```

## Goal

```javascript
export class Goal extends Model {
  static id = new IdentifierField();
  static userID = new ReferenceField(outputOnly());
  static name = new TitleField();
  static include = new BooleanField(outputOnly());
  static startDate = new DateField();
  static startAmount = new MoneyField(min(0), defaultsTo(0));
  static targetDate = new DateField();
  static targetAmount = new MoneyField(moreThan(0));
  static dailyAmount = new MoneyField(outputOnly());
  
  static endsAfterItStarts = new DateOrderRule("startDate", "targetDate");
  static targetCoversStart = new ComparisonRule(
    "startAmount",
    "<=",
    "targetAmount",
  );
};
```

## Investment

```javascript
export class Investment extends Model {
  static id = new IdentifierField();
  static userID = new ReferenceField(outputOnly());
  static name = new TitleField();
  static include = new BooleanField(outputOnly());
  static cashBalance = new MoneyField(defaultsTo(0));
};
```

## Holding

```javascript
export class Holding extends Model {
  static id = new IdentifierField();
  static investmentID = new ReferenceField(immutable());
  static symbol = new TextField(maxLength(8));
  static acquisitionDate = new DateField(outputOnly(), optional());
  static acquisitionPrice = new MoneyField();
  static quantity = new QuantityField();
};
```

## Transaction

```javascript
export class Transaction extends Model {
  static id = new IdentifierField();
  static userID = new ReferenceField(outputOnly());
  static date = new DateField();
  static description = new TitleField();
  static account = new AccountNameField();
  static amount = new TransactionAmountField();
  static type = new TransactionTypeField(optional());
  static category = new CategoryNameField(optional());
  static bankID = new TextField(maxLength(128), outputOnly(), optional());
};
```

## ImportedTransaction

```javascript
export class ImportedTransaction extends Model {
  static id = new IdentifierField();
  static userID = new ReferenceField(outputOnly());
  static date = new DateField();
  static description = new TitleField();
  static account = new AccountNameField();
  static amount = new TransactionAmountField();
  static bankID = new TextField(maxLength(128));
};
```

## Reminder

```javascript
export class Reminder extends Model {
  static id = new IdentifierField();
  static userID = new ReferenceField(outputOnly());
  static description = new TitleField();
  static account = new AccountNameField(optional());
  static amount = new TransactionAmountField(optional());
  static type = new TransactionTypeField(optional());
  static category = new CategoryNameField(optional());
  static startDate = new DateField();
  static monthsBetween = new CountField(max(24));
  static link = new WebAddressField(maxLength(50), optional());
};
```

## Task

```javascript
export class Task extends Model {
  static id = new IdentifierField();
  static userID = new ReferenceField(outputOnly());
  static name = new TitleField(outputOnly());
  static description = new TextField(maxLength(2048), outputOnly());
  static dueDate = new DateField(outputOnly(), optional());
  static complete = new BooleanField(defaultsTo(false));
};
```

## User

```javascript
export class User extends Model {
  static id = new IdentifierField();
  static username = new TextField(minLength(3), maxLength(20));
  static password = new TextField(minLength(8), maxLength(128), inputOnly());
  static firstName = new TextField(maxLength(20), optional());
  static lastName = new TextField(maxLength(20), optional());
  static email = new EmailAddressField(maxLength(50), optional());
};
```
