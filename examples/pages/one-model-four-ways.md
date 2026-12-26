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
  static fields = {
    id: new IdentifierField(),
    accountID: new ReferenceField({ immutable: true }),
    name: new TitleField(),
    startDate: new DateField(),
    startAmount: new MoneyField({ min: 0, default: 0 }),
    targetDate: new DateField(),
    targetAmount: new MoneyField({ min: 0 }),
    notes: new TextField({ maxLength: 1000, optional: true }),
    createdOn: new DateField({ outputOnly: true }),
  };
  
  static rules = {
    endsAfterItStarts: new DateOrderRule("startDate", "targetDate"),
    targetCoversStart: new ComparisonRule("startAmount", "<=", "targetAmount"),
  };
  
  get amountToSave() {
    return this.targetAmount - this.startAmount;
  }
};
```

## Class with field functions

```javascript
export class Goal extends Model {
  static fields = {
    id: identifier(),
    accountID: reference(immutable()),
    name: title(),
    startDate: date(),
    startAmount: money(min(0), defaultsTo(0)),
    targetDate: date(),
    targetAmount: money(min(0)),
    notes: text(maxLength(1000), optional()),
    createdOn: date(outputOnly()),
  };
  
  static rules = {
    endsAfterItStarts: dateOrderRule("startDate", "targetDate"),
    targetCoversStart: comparisonRule("startAmount", "<=", "targetAmount"),
  };
  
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
