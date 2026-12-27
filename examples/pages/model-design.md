# How models are designed

This describes models from the outside in: what a developer writes and sees, then what has to happen inside to make that work, then the information and transformations that it takes.

It's a proposal. [What's left to decide](#whats-left-to-decide) is at the end, along with what's built.

- [1. The developer's experience](#1-the-developers-experience)
- [2. What happens inside](#2-what-happens-inside)
- [3. Information and transformations](#3-information-and-transformations)

## 1. The developer's experience

Five promises shape it:

- **Say it once.** A fact about a field is written in one place, and everything else comes from it.
- **It's an ordinary class.** `new`, `goal.name`, methods, getters, and private fields do what they do anywhere else in JavaScript.
- **A goal is never quietly wrong.** A mistake is an error on the line that made it, and the goal keeps the value it had.
- **Nothing is hidden.** Everything a model knows can be printed.
- **Nothing touches a database unless a line says so.**

### Defining

```javascript
export const Goal = model(class {
  id = identifier(digits());
  name = title();
  startDate = date();
  targetDate = date();
  targetAmount = money(min(0));
  notes = text(maxLength(1000), defaultsTo(""));
  createdOn = date(outputOnly());
  
  endsAfterItStarts = dateOrderRule("startDate", "targetDate");
  
  get label() {
    return this.name.toUpperCase();
  }
});
```

A mistake in a definition is an error when the app starts, and not when the first goal is saved:

```
name: this has to be a kind of field, such as text(), or a rule.
```

`Goal.describe()` shows what a goal is:

```javascript
{
  fields: {
    name: { type: "text", minLength: 1, maxLength: 191 },
    …
  },
  rules: { … },
}
```

### Making a goal

```javascript
const goal = new Goal(record);
```

Everything that's wrong is reported at once:

```
name must have at least 1 character
targetAmount must be at least 0
```

### Changing a goal

```javascript
goal.name = "Car";       // checked right away
goal.name = "";          // error, and the name is still "Car"
goal.nmae = "Boat";      // error: a goal has no field called nmae
goal.id = "8";           // error: an ID never changes
goal.notes = null;       // saved as "", which means the same thing
```

A rule between two fields can't be checked after changing only one of them. Moving a goal to next year changes both dates, and in between, the start is after the end. `patch()` changes them together, and either all of the changes happen or none do:

```javascript
goal.patch({ startDate: "2028-01-01", targetDate: "2028-12-31" });
```

When fields are changed one at a time, rules are checked when the goal is saved.

### Checking input

Input from a form or an API isn't a goal yet. Each operation has its own schema:

```javascript
Goal.createSchema.validate(input); // no ID allowed
Goal.updateSchema.validate(input); // ID required, and every field
Goal.patchSchema.validate(input);  // ID required, and at least one field
```

### Saving and reading

Two functions are opposites of each other:

```javascript
const row = toDatabase(goal, postgres);
const goal = fromDatabase(Goal, row, postgres);
```

`toDatabase()` checks the whole goal first, rules included. `fromDatabase()` gives back a goal, already checked. A model has no `save()`, because it knows nothing about databases.

### Creating the tables

```javascript
createTables({ Goal, Account }, postgres); // SQL, as text
planMigration({ before, after, engine: postgres }); // SQL, as text
```

Neither one runs anything. They return SQL to read, save, and run.

## 2. What happens inside

Each process finds information somewhere, transforms it, and puts the result somewhere else. Two ideas keep them simple:

- **Every check is a function and a fact.** `maxLength(191)` holds a function that tests a value, and the fact `{ maxLength: 191 }`. JavaScript runs the function. Everything else, such as a table or a form, reads the fact.
- **There's one way in.** Every value that gets into a goal goes through the same process, [Accept a value](#accept-a-value), wherever it came from.

```mermaid
flowchart TD
  A[("Definition<br/>goal.js")] --> B["Read the definition"]
  B --> C[("Model description<br/>fields, checks, rules")]
  C --> D["Build the class"]
  C --> E["Describe the table"]
  E --> H[("Table description")]
  H --> I["Generate the DDL"]
  G[("Engine guide<br/>Postgres")] --> I
  I --> J[("Database")]
  D --> K[("Goal class<br/>properties, schemas")]
  K --> L["Accept a value"]
  L --> M[("A goal's values")]
  M --> N["Convert to a row"]
  N --> J
  J --> O["Convert to a goal"]
  O --> L
```

### Read the definition

Runs once, when `model()` is called.

- **Finds:** the class that was written.
- **Transforms:** makes one throwaway instance, so that its fields run. Sorts what's on it into fields, rules, and anything else, which it leaves alone. Collects each field's functions and facts, and confirms that they make sense together, such as a default that passes the field's own checks.
- **Puts:** the model description.

### Build the class

Runs right after that.

- **Finds:** the model description, and the class that was written.
- **Transforms:** makes a class that extends the one that was written, so its methods and getters still work. Its constructor finishes last, and replaces each field's definition with a property.
- **Puts:** the class that the app uses as `Goal`.

### Build a schema

Runs the first time that a schema is used, and keeps the result.

- **Finds:** the model description, and the name of the operation.
- **Transforms:** decides for each field whether the operation requires it, allows it, or refuses it. An ID is refused in a create and required in a patch. Keeps the fields that are left, with their functions, and adds the rules.
- **Puts:** the schema for that operation.

### Accept a value

Runs for every value: in `new Goal(record)`, in `goal.name = "Car"`, in a schema, and in a row that was read.

- **Finds:** the new value, and the field's functions.
- **Transforms:** first makes it the one value that has that meaning, so `null` in `notes` becomes `""`. Then runs every function on it.
- **Puts:** the value into the goal. If a function fails, it puts nothing there and reports the error.

### Check the whole goal

Runs in `new Goal(record)`, in `patch()`, and before a goal is saved.

- **Finds:** the goal's values, and the rules in the model description.
- **Transforms:** runs each rule on the fields that it names. A rule doesn't apply while one of them is empty.
- **Puts:** nothing. It either passes or reports every rule that failed.

### Describe the table

- **Finds:** the facts in the model description. It never reads the functions.
- **Transforms:** keeps the facts that say what can be saved, such as `maxLength`, and drops the ones about who can send a value, such as `outputOnly`.
- **Puts:** the table description. It names no database, so one description works for all of them:

```javascript
{
  Goal: {
    columns: {
      name: { type: "text", minLength: 1, maxLength: 191 },
      …
    },
    rules: { … },
  },
}
```

A check that's only a function has no fact, so a database can't enforce it. The model description marks it as `custom`, so that isn't hidden.

### Generate the DDL

Runs when a developer or a deployment asks for it. For `name`, it goes through these steps:

1. **Finds** the column's facts in the table description: `{ type: "text", minLength: 1, maxLength: 191 }`.
2. **Chooses a type** by looking up `text` with a `maxLength` in the engine guide. For Postgres, that's `varchar(191)`.
3. **Decides on `not null` and a default.** A column is `not null` unless its field says `optional()`.
4. **Turns the other facts into constraints.** `minLength: 1` becomes `char_length("name") >= 1`. The type already covers `maxLength`, so that isn't repeated.
5. **Adds what belongs to the whole table:** the primary key from `identifier()`, and a constraint for each rule.
6. **Puts** it all together as a `create table` statement, as text.

### Plan a migration

- **Finds:** the table description that was saved with the last migration, and the one that the models give now.
- **Transforms:** compares the two, and uses the engine guide to turn each difference into a statement. When the descriptions can't say what to do with saved data, such as a new field with no default, it stops and asks.
- **Puts:** the statements in a migration, as text, with the new table description saved beside them for next time.

### Convert to a row

- **Finds:** the goal's values, the facts, and the engine guide.
- **Transforms:** checks the whole goal. Then turns each value into what the engine stores, such as `true` into `1` for SQLite.
- **Puts:** a row, ready to save.

### Convert to a goal

- **Finds:** a row, the facts, and the engine guide.
- **Transforms:** turns each value back. Postgres returns an amount as the text `"6000.00"`, which becomes the number `6000`. An ID becomes text. Every value then goes through [Accept a value](#accept-a-value).
- **Puts:** a new goal.

## 3. Information and transformations

### Where information is kept

Some of this is written by someone, or saved. The rest is worked out from it, and is never edited.

**Written or saved:**

- **Definition.** The class in `goal.js`. One for each model.
- **Engine guide.** For each kind of fact, what one database calls it, and how to convert a value each way. One for each engine, and the only place that knows about that engine.
- **A goal's values.** One set for each goal, reachable only through its properties. This is why nothing can get in without being checked.
- **Rows.** What the database holds.

**Worked out:**

- **Model description.** Every field, with its functions and facts, and every rule. It can't change once it's made. Everything below comes from it, and nothing goes back to the class that was written.
- **Goal class.** What the app imports.
- **Schemas.** Up to four for each model.
- **Table description.** What each table holds, without naming a database. A copy is saved with each migration, because the next migration needs to know what was there before.

### What has to be written

- **`model(class)`** → Goal class. Reads the definition, then builds the class.
- **`acceptValue(field, value)`** → a value, or errors. Properties, schemas, and rows all use it.
- **`checkRules(description, values)`** → nothing, or errors.
- **`schemaFor(description, operation)`** → schema.
- **`describeTables(descriptions)`** → table descriptions.
- **`createTables(tables, engine)`** → SQL.
- **`planMigration(before, after, engine)`** → SQL, or a question.
- **`toDatabase(goal, engine)`** → row.
- **`fromDatabase(Goal, row, engine)`** → goal.

They depend on each other in one direction. The first five name no database. The last four use the engine guide, and none of the first five use them.

## What's left to decide

- **How the step is written.** This page uses `const Goal = model(class { … })`. There's only one thing called `Goal`, it's the one that works, and the step can't be forgotten. The cost is that the class has no name of its own in logs. [The other ways](turning-a-definition-into-a-model.md) include converting every model at once in `models.js`.
- **Whether `patch()` changes the goal or returns another one.** This page has it change the goal, the same as `goal.name = "Car"` does. If it returned another one, a line that ignored the result would do nothing, without an error.
- **Whether a goal's own checks run right away.** This page says yes, and leaves rules between fields for later.

## What's built

- **In the prototype:** reading a definition, all four schemas, rules, table descriptions, SQL, migrations, and converting a row to a plain record.
- **In a small sample only:** the step that builds a class, and properties that check right away, in [`lifecycle.js`](../fields/lifecycle.js).
- **Not yet:** one shared `acceptValue()`, `toDatabase()`, `fromDatabase()` giving back a goal, `patch()` changing the goal, and saving the table description with a migration.
