# A goal model, written three ways

A model describes a kind of thing once: its fields, what a caller can do with each one, and the rules between them. Every schema comes from it. This is a prototype for [#31](https://github.com/chriscalo/schema-fns/issues/31), to find out which way of writing a model reads best.

All three make the same model and pass the same tests.

## Writing a model

**As functions,** the way a schema is written today: [`goal-model.functions.js`](goal-model.functions.js)

```javascript
export const GoalModel = model(
  key("id", identifier()),
  key("accountID", required(), immutable(), id()),
  key("name", required(), string.maxLength(191)),
  key("startDate", required(), string.isoDate()),
  key("startAmount", defaultsTo(0), money()),
  key("targetDate", required(), string.isoDate()),
  key("targetAmount", required(), money()),
  key("notes", optional(), string.maxLength(1000)),
  key("createdOn", outputOnly(), string.isoDate()),
  
  datesInOrder("startDate", "targetDate"),
  increasingOrEqual("startAmount", "targetAmount"),
);
```

**As an object:** [`goal-model.object.js`](goal-model.object.js)

```javascript
export const GoalModel = model({
  id: identifier(),
  accountID: required(immutable(), id()),
  name: required(string.maxLength(191)),
  startDate: required(string.isoDate()),
  startAmount: defaultsTo(0, money()),
  targetDate: required(string.isoDate()),
  targetAmount: required(money()),
  notes: optional(string.maxLength(1000)),
  createdOn: outputOnly(string.isoDate()),
},
  datesInOrder("startDate", "targetDate"),
  increasingOrEqual("startAmount", "targetAmount"),
);
```

**As a class:** [`goal-model.class.js`](goal-model.class.js)

```javascript
export class GoalModel extends Model {
  id = identifier();
  accountID = required(immutable(), id());
  name = required(string.maxLength(191));
  startDate = required(string.isoDate());
  startAmount = defaultsTo(0, money());
  targetDate = required(string.isoDate());
  targetAmount = required(money());
  notes = optional(string.maxLength(1000));
  createdOn = outputOnly(string.isoDate());
  
  endsAfterItStarts = datesInOrder(this.startDate, this.targetDate);
  targetCoversStart = increasingOrEqual(this.startAmount, this.targetAmount);
};
```

`money()` and `id()` are ordinary schemas that belong to the app, in [`checks.js`](checks.js).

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
