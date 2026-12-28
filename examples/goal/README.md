# A goal model

A model describes a kind of thing once: its fields, what a caller can do with each one, and the rules between them. Schemas, forms, and tables come from it. This is a prototype for [#31](https://github.com/chriscalo/schema-fns/issues/31), to find out which way of writing a model reads best.

## To read

- [A goal model](../pages/goal-model.md)
- [How a class of plain fields works](../pages/how-a-class-works.md)
- [The table in each database](../pages/tables.md)
- [Migrations, by example](../pages/migrations.md)
- [Every Viaticus model](../viaticus/README.md)

## Using a model

```javascript
const goal = new Goal(record);

goal.patch({ targetAmount: 6000 });
// another Goal, with one field changed

goal.patch({ targetDate: "2026-06-01" });
// error: targetDate must be after startDate

goal.isSameEntity(other); // The same goal?
goal.isSameRecord(other); // With nothing changed?
```

**Schemas** check what goes in and out of each operation:

```javascript
Goal.createSchema.validate(input);
Goal.updateSchema.validate(input);
Goal.patchSchema.validate(input);
Goal.outputSchema.validate(goal);
```

## In an operation

From [`goal-operations.js`](goal-operations.js):

```javascript
patch: operation(
  validateWithSchema(Goal.patchSchema, { expose: true }),
  changeFields,
  saveGoal,
  validateWithSchema(Goal.outputSchema),
),
```

```javascript
async function changeFields(changes) {
  const goal = await findGoal(changes.id);
  return exposeErrors(() => goal.patch(changes));
}
```

## In a Vue form

From [`GoalForm.vue`](../form/GoalForm.vue), which both creates and edits a goal. The model says what each input accepts and what's wrong, and `EntityForm` saves it and explains what went wrong, so the page repeats none of it:

```vue
<EntityForm :model="Goal" :id="id" v-slot="{ entity: goal }">
  <h1>Edit Goal</h1>
  
  <Field name="name" label="Name" />
  <Field name="targetDate" label="Target date" />
  <Field name="targetAmount" label="Target amount" />
  
  <p>Left to save: ${{ goal.amountToSave }}</p>
</EntityForm>
```

[The same form](../form/EntityForm.vue) works for any model.

## How it was checked

- **Every style** passes the same tests, for every operation.
- **Random inputs:** the same rules were written a second time by hand, and the two agreed on every random input.
- **Real databases:** random goals went through the model and into tables made from it, and the two agreed on which ones were valid.
- **Migrations** ran on tables with rows in them. Afterward each table had to match one made new, with its data kept. That includes 200 random pairs of models in each database.
- **The form** ran in a simulated browser: typing, saving, and showing errors.

The tests run Postgres and SQLite. They also run MySQL when the environment has `MYSQL_SOCKET`, `MYSQL_USER`, `MYSQL_PASSWORD`, and `MYSQL_DATABASE`, two empty databases (that name with `_main` and `_spare` added), and the `mysql2` package.

## What it can't do yet

- **A rule that depends on the kind of record,** such as holdings for an investment account only.
- **A rule between fields other than these two kinds.** `DateOrderRule` and `ComparisonRule` are the only ones.
- **A link from one table to another,** an index, or a value that has to be unique. Tables have none of them.
- **A column with a different name from its field,** such as `target_date` for `targetDate`.
- **A migration run from the command line.** The SQL is written and tested, but nothing saves it to a folder yet.
- **A field that has one type going in and another coming out,** such as text and a `Date`.
- **Friendly names in messages.** They say `targetDate`, not "Target date".
- **A check that has to wait,** such as one that asks a server.
