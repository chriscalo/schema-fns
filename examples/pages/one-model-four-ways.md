# One model, four ways

All four make the same model. Imports are left out.

## Functions

```javascript
export const Goal = model(
  field("id", identifier()),
  field("accountID", reference(), immutable()),
  field("name", title()),
  field("startDate", date()),
  field("startAmount", money(), min(0), defaultsTo(0)),
  field("targetDate", date()),
  field("targetAmount", money(), min(0)),
  field("notes", text(), maxLength(1000), optional()),
  field("createdOn", date(), outputOnly()),
  
  rule("endsAfterItStarts", dateOrderRule("startDate", "targetDate")),
  rule(
    "targetCoversStart",
    comparisonRule("startAmount", "<=", "targetAmount"),
  ),
);
```

## Object

```javascript
export const Goal = model({
  fields: {
    id: identifier(),
    accountID: reference(immutable()),
    name: title(),
    startDate: date(),
    startAmount: money(min(0), defaultsTo(0)),
    targetDate: date(),
    targetAmount: money(min(0)),
    notes: text(maxLength(1000), optional()),
    createdOn: date(outputOnly()),
  },
  
  rules: {
    endsAfterItStarts: dateOrderRule("startDate", "targetDate"),
    targetCoversStart: comparisonRule("startAmount", "<=", "targetAmount"),
  },
});
```

## Class with field classes

```javascript
export class Goal extends Model {
  static id = new IdentifierField();
  static accountID = new ReferenceField(immutable());
  static name = new TitleField();
  static startDate = new DateField();
  static startAmount = new MoneyField(min(0), defaultsTo(0));
  static targetDate = new DateField();
  static targetAmount = new MoneyField(min(0));
  static notes = new TextField(maxLength(1000), optional());
  static createdOn = new DateField(outputOnly());
  
  static endsAfterItStarts = new DateOrderRule("startDate", "targetDate");
  static targetCoversStart = new ComparisonRule(
    "startAmount",
    "<=",
    "targetAmount",
  );
  
  get amountToSave() {
    return this.targetAmount - this.startAmount;
  }
};
```

## Class with field functions

```javascript
export class Goal extends Model {
  static id = identifier();
  static accountID = reference(immutable());
  static name = title();
  static startDate = date();
  static startAmount = money(min(0), defaultsTo(0));
  static targetDate = date();
  static targetAmount = money(min(0));
  static notes = text(maxLength(1000), optional());
  static createdOn = date(outputOnly());
  
  static endsAfterItStarts = dateOrderRule("startDate", "targetDate");
  static targetCoversStart = comparisonRule(
    "startAmount",
    "<=",
    "targetAmount",
  );
  
  get amountToSave() {
    return this.targetAmount - this.startAmount;
  }
};
```

## Using it, whichever way it's written

```javascript
const { value } = Goal.createSchema.validate(input);

const goal = new Goal(record);
const changed = goal.patch({ targetAmount: 6000 });

changed.isSameEntity(goal); // true
changed.isSameRecord(goal); // false
goal.targetAmount = 6000;   // an error: a record doesn't change
```
