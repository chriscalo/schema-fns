# Every Viaticus model, as classes with field classes

Copied from [`examples/viaticus/models.class.js`](/examples/viaticus/models.class.js).

## Account

```javascript
export class Account extends Model {
  id = new IdentifierField(digits());
  userID = new ReferenceField(digits(), outputOnly());
  name = new TitleField();
  include = new BooleanField(outputOnly());
  type = new ChoiceField(["ASSET", "LIABILITY"]);
  institutionID = new TextField(maxLength(32), defaultsTo(""));
  websiteLink = new WebAddressField(maxLength(2048), defaultsTo(""));
};
```

## Expense

```javascript
export class Expense extends Model {
  id = new IdentifierField(digits());
  userID = new ReferenceField(digits(), outputOnly());
  name = new TitleField();
  include = new BooleanField(outputOnly());
  movingAverageDays = new CountField(min(1));
};
```

## Goal

```javascript
export class Goal extends Model {
  id = new IdentifierField(digits());
  userID = new ReferenceField(digits(), outputOnly());
  name = new TitleField();
  include = new BooleanField(outputOnly());
  startDate = new DateField();
  startAmount = new MoneyField(min(0), defaultsTo(0));
  targetDate = new DateField();
  targetAmount = new MoneyField(moreThan(0));
  dailyAmount = new MoneyField(outputOnly());
  
  endsAfterItStarts = new DateOrderRule("startDate", "targetDate");
  targetCoversStart = new ComparisonRule("startAmount", "<=", "targetAmount");
};
```

## Investment

```javascript
export class Investment extends Model {
  id = new IdentifierField(digits());
  userID = new ReferenceField(digits(), outputOnly());
  name = new TitleField();
  include = new BooleanField(outputOnly());
  cashBalance = new MoneyField(defaultsTo(0));
};
```

## Holding

```javascript
export class Holding extends Model {
  id = new IdentifierField(digits());
  investmentID = new ReferenceField(digits(), immutable());
  symbol = new TextField(minLength(1), maxLength(8));
  acquisitionDate = new DateField(outputOnly(), optional());
  acquisitionPrice = new MoneyField();
  quantity = new QuantityField();
};
```

## Transaction

```javascript
export class Transaction extends Model {
  id = new IdentifierField(digits());
  userID = new ReferenceField(digits(), outputOnly());
  date = new DateField();
  description = new TitleField();
  account = new AccountNameField();
  amount = new TransactionAmountField();
  type = new TransactionTypeField(optional());
  category = new CategoryNameField(defaultsTo(""));
  bankID = new TextField(maxLength(128), outputOnly(), optional());
};
```

## ImportedTransaction

```javascript
export class ImportedTransaction extends Model {
  id = new IdentifierField(digits());
  userID = new ReferenceField(digits(), outputOnly());
  date = new DateField();
  description = new TitleField();
  account = new AccountNameField();
  amount = new TransactionAmountField();
  bankID = new TextField(minLength(1), maxLength(128));
};
```

## Reminder

```javascript
export class Reminder extends Model {
  id = new IdentifierField(digits());
  userID = new ReferenceField(digits(), outputOnly());
  description = new TitleField();
  account = new AccountNameField(defaultsTo(""));
  amount = new TransactionAmountField(optional());
  type = new TransactionTypeField(optional());
  category = new CategoryNameField(defaultsTo(""));
  startDate = new DateField();
  monthsBetween = new CountField(max(24));
  link = new WebAddressField(maxLength(50), defaultsTo(""));
};
```

## Task

```javascript
export class Task extends Model {
  id = new IdentifierField(digits());
  userID = new ReferenceField(digits(), outputOnly());
  name = new TitleField(outputOnly());
  description = new TextField(maxLength(2048), outputOnly());
  dueDate = new DateField(outputOnly(), optional());
  complete = new BooleanField(defaultsTo(false));
};
```

## User

```javascript
export class User extends Model {
  id = new IdentifierField(digits());
  username = new TextField(minLength(3), maxLength(20));
  password = new TextField(minLength(8), maxLength(128), inputOnly());
  firstName = new TextField(maxLength(20), defaultsTo(""));
  lastName = new TextField(maxLength(20), defaultsTo(""));
  email = new EmailAddressField(maxLength(50), defaultsTo(""));
};
```
