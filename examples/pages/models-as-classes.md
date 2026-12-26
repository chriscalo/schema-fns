# Every Viaticus model: as classes

Copied from [`examples/viaticus/models.class.js`](/examples/viaticus/models.class.js).

## Account

```javascript
export class AccountModel extends Model {
  id = new IdentifierField();
  userID = new ReferenceField({ outputOnly: true });
  name = new TitleField();
  include = new BooleanField({ outputOnly: true });
  type = new ChoiceField({ choices: ["ASSET", "LIABILITY"] });
  institutionID = new TextField({ maxLength: 32, optional: true });
  websiteLink = new TextField({
    maxLength: 2048,
    format: "url",
    optional: true,
  });
};
```

## Expense

```javascript
export class ExpenseModel extends Model {
  id = new IdentifierField();
  userID = new ReferenceField({ outputOnly: true });
  name = new TitleField();
  include = new BooleanField({ outputOnly: true });
  movingAverageDays = new WholeNumberField({ minimum: 1 });
};
```

## Goal

```javascript
export class GoalModel extends Model {
  id = new IdentifierField();
  userID = new ReferenceField({ outputOnly: true });
  name = new TitleField();
  include = new BooleanField({ outputOnly: true });
  startDate = new DateField();
  startAmount = new MoneyField({ default: 0, minimum: 0 });
  targetDate = new DateField();
  targetAmount = new MoneyField({ positive: true });
  dailyAmount = new MoneyField({ outputOnly: true });
  
  endsAfterItStarts = new DatesInOrder(this.startDate, this.targetDate);
  targetCoversStart = new IncreasingOrEqual(
    this.startAmount,
    this.targetAmount,
  );
};
```

## Investment

```javascript
export class InvestmentModel extends Model {
  id = new IdentifierField();
  userID = new ReferenceField({ outputOnly: true });
  name = new TitleField();
  include = new BooleanField({ outputOnly: true });
  cashBalance = new MoneyField({ default: 0 });
};
```

## Holding

```javascript
export class HoldingModel extends Model {
  id = new IdentifierField();
  investmentID = new ReferenceField({ immutable: true });
  symbol = new TextField({ maxLength: 8 });
  acquisitionDate = new DateField({ outputOnly: true, optional: true });
  acquisitionPrice = new MoneyField();
  quantity = new QuantityField();
};
```

## Transaction

```javascript
export class TransactionModel extends Model {
  id = new IdentifierField();
  userID = new ReferenceField({ outputOnly: true });
  description = new TitleField();
  account = new AccountNameField();
  amount = new TransactionAmountField();
  type = new TransactionTypeField({ optional: true });
  category = new CategoryNameField({ optional: true });
  date = new DateField();
  bankID = new TextField({ maxLength: 128, outputOnly: true, optional: true });
};
```

## Imported Transaction

```javascript
export class ImportedTransactionModel extends Model {
  id = new IdentifierField();
  userID = new ReferenceField({ outputOnly: true });
  description = new TitleField();
  account = new AccountNameField();
  amount = new TransactionAmountField();
  date = new DateField();
  bankID = new TextField({ maxLength: 128 });
};
```

## Reminder

```javascript
export class ReminderModel extends Model {
  id = new IdentifierField();
  userID = new ReferenceField({ outputOnly: true });
  description = new TitleField();
  account = new AccountNameField({ optional: true });
  amount = new TransactionAmountField({ optional: true });
  type = new TransactionTypeField({ optional: true });
  category = new CategoryNameField({ optional: true });
  startDate = new DateField();
  monthsBetween = new WholeNumberField({ minimum: 0, maximum: 24 });
  link = new TextField({ maxLength: 50, format: "url", optional: true });
};
```

## Task

```javascript
export class TaskModel extends Model {
  id = new IdentifierField();
  userID = new ReferenceField({ outputOnly: true });
  name = new TitleField({ outputOnly: true });
  description = new TextField({ maxLength: 2048, outputOnly: true });
  dueDate = new DateField({ outputOnly: true, optional: true });
  complete = new BooleanField({ default: false });
};
```

## User

```javascript
export class UserModel extends Model {
  id = new IdentifierField();
  username = new TextField({ minLength: 3, maxLength: 20 });
  password = new TextField({ minLength: 8, maxLength: 128, inputOnly: true });
  firstName = new TextField({ maxLength: 20, optional: true });
  lastName = new TextField({ maxLength: 20, optional: true });
  email = new TextField({ maxLength: 50, format: "email", optional: true });
};
```

## The kinds of field, as classes

```javascript
class ReferenceField extends Field {
  constructor(options) {
    super(options, id());
  }
}

class TitleField extends Field {
  constructor(options) {
    super(options, title());
  }
}

class AccountNameField extends Field {
  constructor(options) {
    super(options, accountName());
  }
}

class CategoryNameField extends Field {
  constructor(options) {
    super(options, categoryName());
  }
}

class TransactionTypeField extends Field {
  constructor(options) {
    super(options, transactionType());
  }
}

class TransactionAmountField extends Field {
  constructor(options) {
    super(options, transactionAmount());
  }
}

class QuantityField extends Field {
  constructor(options) {
    super(options, quantity());
  }
}

class WholeNumberField extends Field {
  constructor({ minimum, maximum, ...options } = {}) {
    const checks = [wholeNumber()];
    if (minimum !== undefined) checks.push(number.min(minimum));
    if (maximum !== undefined) checks.push(number.max(maximum));
    super(options, ...checks);
  }
}

class MoneyField extends Field {
  constructor({ minimum, positive: isPositive, ...options } = {}) {
    const checks = [money()];
    if (minimum !== undefined) checks.push(number.min(minimum));
    if (isPositive) checks.push(number.positive());
    super(options, ...checks);
  }
}
```
