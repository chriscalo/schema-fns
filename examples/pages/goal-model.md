# A goal model

Copied from [`examples/goal/goal.js`](/examples/goal/goal.js).

```javascript
export class Goal extends Model {
  id = identifier(digits());
  accountID = reference(digits(), immutable());
  name = title();
  startDate = date();
  startAmount = money(min(0), defaultsTo(0));
  targetDate = date();
  targetAmount = money(min(0));
  notes = text(maxLength(1000), defaultsTo(""));
  createdOn = date(outputOnly());
  
  endsAfterItStarts = dateOrderRule("startDate", "targetDate");
  targetCoversStart = comparisonRule("startAmount", "<=", "targetAmount");
  
  get amountToSave() {
    return this.targetAmount - this.startAmount;
  }
};
```

## Using it

```javascript
const goal = new Goal(record); // an error if anything's wrong

goal.name;                     // "Boat"
goal.amountToSave;             // 5000
goal.name = "Car";             // checked when it's handed off

goal.patch({ name: "Car" });   // another Goal, already checked

Goal.createSchema.validate(input);
Goal.updateSchema.validate(input);
Goal.patchSchema.validate(input);
Goal.outputSchema.validate(goal);

createTables({ Goal }, postgres);
```
