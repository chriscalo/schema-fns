# A goal model, written three ways

A model describes a kind of thing once: its fields, what a caller can do with each one, and the rules between them. Every schema comes from it. This is a prototype for [#31](https://github.com/chriscalo/schema-fns/issues/31), to find out which way of writing a model reads best.

All three make the same model and pass the same tests.

## Writing a model

**As functions:** [`goal-model.functions.js`](goal-model.functions.js)

Each line starts with what kind of field it is, then its name, then its checks. The four kinds come from Google's [AIP-203](https://google.aip.dev/203).

```javascript
export const GoalModel = model(
  identifier("id"),
  required("accountID", immutable(), id()),
  required("name", string.maxLength(191)),
  required("startDate", string.isoDate()),
  optional("startAmount", defaultsTo(0), money()),
  required("targetDate", string.isoDate()),
  required("targetAmount", money()),
  optional("notes", string.maxLength(1000)),
  outputOnly("createdOn", string.isoDate()),
  
  datesInOrder("startDate", "targetDate"),
  increasingOrEqual("startAmount", "targetAmount"),
);
```

**As an object:** [`goal-model.object.js`](goal-model.object.js)

```javascript
export const GoalModel = model({
  fields: {
    id: identifier(),
    accountID: required(immutable(), id()),
    name: required(string.maxLength(191)),
    startDate: required(string.isoDate()),
    startAmount: optional(defaultsTo(0), money()),
    targetDate: required(string.isoDate()),
    targetAmount: required(money()),
    notes: optional(string.maxLength(1000)),
    createdOn: outputOnly(string.isoDate()),
  },
  
  rules: {
    endsAfterItStarts: datesInOrder("startDate", "targetDate"),
    targetCoversStart: increasingOrEqual("startAmount", "targetAmount"),
  },
});
```

**As a class:** [`goal-model.class.js`](goal-model.class.js)

Every field and rule is an instance of a class, as in Django. A field is required unless it says otherwise.

```javascript
export class GoalModel extends Model {
  id = new IdentifierField();
  accountID = new ReferenceField({ immutable: true });
  name = new TextField({ maxLength: 191 });
  startDate = new DateField();
  startAmount = new MoneyField({ default: 0 });
  targetDate = new DateField();
  targetAmount = new MoneyField();
  notes = new TextField({ maxLength: 1000, optional: true });
  createdOn = new DateField({ outputOnly: true });
  
  endsAfterItStarts = new DatesInOrder(this.startDate, this.targetDate);
  targetCoversStart = new IncreasingOrEqual(
    this.startAmount,
    this.targetAmount,
  );
};
```

The app adds its own checks. `money()` and `id()` are ordinary schemas, in [`checks.js`](checks.js). For the class, `MoneyField` and `ReferenceField` wrap them, in [`fields.js`](fields.js).

## Using a model

**Create** fills in what was left out:

```javascript
GoalModel.create({
  accountID: 3,
  name: "Boat",
  startDate: "2027-01-01",
  targetDate: "2027-12-31",
  targetAmount: 5000,
});

// {
//   accountID: 3,
//   name: "Boat",
//   startDate: "2027-01-01",
//   startAmount: 0,
//   targetDate: "2027-12-31",
//   targetAmount: 5000,
//   notes: null,
// }
```

**Patch** returns a changed copy, and checks the rules against the whole record:

```javascript
GoalModel.patch(goal, { id: 7, targetAmount: 6000 });
// { ...goal, targetAmount: 6000 }

GoalModel.patch(goal, { id: 7, targetDate: "2026-06-01" });
// targetDate must be after startDate
```

**Update** does the same, and replaces every field that can be changed.

**Compare** two records:

```javascript
GoalModel.isSameEntity(monday, tuesday); // The same goal?
GoalModel.isSameRecord(monday, tuesday); // With nothing changed?
```

**Get the schema** for any operation:

```javascript
GoalModel.schemaFor("create");
GoalModel.schemaFor("update");
GoalModel.schemaFor("patch");
GoalModel.schemaFor("output");
```

## In an operation

From [`goal-operations.js`](goal-operations.js):

```javascript
patch: operation(
  validateWithSchema(GoalModel.schemaFor("patch"), { expose: true }),
  changeFields,
  saveGoal,
  validateWithSchema(GoalModel.schemaFor("output")),
),
```

```javascript
async function changeFields(changes) {
  const goal = await findGoal(changes.id);
  return exposeErrors(() => GoalModel.patch(goal, changes));
}
```

## In a Vue form

From [`EditGoal.vue`](EditGoal.vue). The model says what each input accepts and what's wrong, so the form repeats none of it:

```vue
<label>
  Name
  <input v-bind="form.input('name')" v-model="form.data.name" />
  <em>{{ form.error("name") }}</em>
</label>
```

```javascript
const form = useModelForm({
  model: GoalModel,
  operation: "update",
  record: props.goal,
  submit: props.save,
});
```

That input comes out as `<input name="name" type="text" required maxlength="191">`.

## In a database

The model knows nothing about databases. [`create-table.js`](create-table.js) reads the model from outside, and writes the SQL for Postgres or MySQL:

```sql
create table "Goal" (
  "id" bigint generated always as identity primary key,
  "name" varchar(191) not null,
  "startAmount" numeric(16, 2) not null default 0,
  ...
  constraint "endsAfterItStarts" check ("startDate" < "targetDate"),
  constraint "targetCoversStart" check ("startAmount" <= "targetAmount")
);
```

## How it was checked

- **All three styles** pass the same tests, for every operation.
- **Random inputs:** the same rules were written a second time by hand, and the two agreed on every one of 40,000 random inputs.
- **Real databases:** random goals went through the model and into tables made from it. The model and the table agreed on which ones were valid, in Postgres and in MySQL.
- **The form** ran in a simulated browser: typing, saving, and showing errors.

## What it can't do yet

- **A rule that depends on the kind of record,** such as holdings for an investment account only.
- **A rule between fields other than these two.** `datesInOrder()` and `increasingOrEqual()` are the only ones.
- **A field that has one type going in and another coming out,** such as text and a `Date`.
- **Friendly names in messages.** They say `targetDate`, not "Target date".
- **A check that has to wait,** such as one that asks a server.
