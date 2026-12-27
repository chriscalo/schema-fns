# How models are designed

This describes models from the outside in: what a developer writes and sees, then what has to happen inside to make that work, then the information and transformations that it takes.

It's a proposal. [What's left to decide](#whats-left-to-decide) is at the end, along with what's built.

- [1. The developer's experience](#1-the-developers-experience)
- [2. What happens inside](#2-what-happens-inside)
- [3. Information and transformations](#3-information-and-transformations)

## Three guarantees

Everything here has to keep these true:

1. **A valid record can always be saved.** Only something outside the record can stop it, such as a lost connection.
2. **A row from the database can always become a record,** without an error.
3. **A round trip loses nothing.** Saving a record and reading it back gives the same record.

Two decisions keep them true:

- **Only the model writes to the database.** Nothing else saves a record.
- **The database enforces every check anyway.** It's the last layer, and it never relies on the model having done its job.

The model repeats the database's checks for two reasons: so that bad data never gets as far as the database, and so that finding out about a problem doesn't take a trip there.

Checks are layers. A form can accept more than the model does, and the model can write a value differently than the database does. The layers don't have to be identical. Each one only has to accept everything that the next one hands it, in both directions.

[Tests on real databases](../database/round-trips.test.js) try the values most likely to break a guarantee, such as an emoji, `-0`, and the largest whole number.

Some things aren't covered yet:

- **What only the database knows,** such as whether a name is already taken, or whether an account was just deleted. The record is valid, and saving it still fails. That has to be a clear error of its own.
- **Checks that the tables don't have yet:** web addresses, email addresses, and checks written as a plain function. Each one needs a form that a database can run, or a model that uses it can't be given a table.
- **Rules that get stricter.** Lowering a limit from 191 to 100 characters makes some saved rows wrong, so a migration has to deal with them first.

## 1. The developer's experience

Five promises shape it:

- **Say it once.** A fact about a field is written in one place, and everything else comes from it.
- **It's an ordinary class.** `new`, `goal.name`, methods, getters, and private fields do what they do anywhere else in JavaScript.
- **A wrong goal is never saved, and never hides it.** A goal can be wrong while it's being created or edited. It says what's wrong, and it can't be saved until that's fixed.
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

The record can be wrong, or unfinished. Everything that's wrong is listed in `goal.errors`:

```
name must have at least 1 character
targetAmount must be at least 0
```

### Creating and editing a goal

```javascript
goal.name = "";       // allowed, as when someone clears it to type a new one
goal.errors.name;     // "name must have at least 1 character"

goal.name = "Car";
goal.errors.name;     // undefined
```

Rules between fields work the same way. Moving a goal to next year changes both dates, and in between, the start is after the end. `goal.errors` says so until the second date is changed.

A goal that's being created has no ID, because the database makes it. That isn't an error until something needs the ID, such as an update.

The data at rest in the database is always right, and a goal in the middle of being edited might not be. The check is at the line between them: `encode()` refuses a goal that has errors, and there's no way to skip it.

### Knowing its own state

Every entity can say which state it's in: `entity.state`. This is a proposal.

```mermaid
flowchart TD
  A["empty<br/>a new entity starts here"] --> C["has errors<br/>changed, and something is wrong"]
  B["saved<br/>an edit starts here"] --> C
  C <--> D["ready<br/>changed, and nothing is wrong"]
  D --> E["submitting<br/>sent, waiting for a reply"]
  E -->|"create or update accepted"| F["saved"]
  E -->|"delete accepted"| G["deleted"]
  E -->|"refused, something is wrong"| H["has errors"]
  E -->|"refused, it changed in the store"| K["out of date"]
  K -->|"start from the newer record"| D
  E -->|"no reply"| I["unconfirmed"]
  I -->|"again, with the same ID"| J["submitting"]
```

- **`empty`:** a new entity that nobody has changed. Its fields hold their defaults.
- **`has errors`:** changed, and something's wrong. It may be what was typed, or something only the store knows, such as a name that's already taken.
- **`ready`:** changed, with nothing wrong.
- **`submitting`:** sent, with no reply yet.
- **`unconfirmed`:** sent, and the reply never came. It may or may not have been saved. Sending the same submission again, with the same ID, finds out without saving it twice.
- **`saved`:** nothing that someone can set differs from what the store last returned.
- **`out of date`:** the store refused an update, because the record has changed there since this entity started. What was typed is kept, and the newer record is there to compare it with.
- **`deleted`:** the store no longer has it.

Creating and editing share all of these. They differ only in where they start, which is `empty` or `saved`.

**The state is worked out, not set.** An entity keeps its values, the record it started from, and what was submitted. Everything else is a comparison between them, so the state can't contradict the values. Changing a value and then changing it back makes an entity `saved` again.

**An ID doesn't show that something is saved,** because an app can make an ID before saving. What shows it is a record that came back from the store.

**`saved` means the same as the last record that came back,** and not the same as what the store has now. Someone else may have changed it since. So every entity has a hash, which is a short fingerprint of the values that someone can set. An update sends the hash of the record it started from, and the store refuses the update if that's not the hash of what it has now.

**The database and JavaScript each work out the hash by themselves,** and get the same one. In JavaScript it's a property, `entity.hash`. In the database it's a computed column, `hash`, which changes whenever the row does. That lets the database compare and save in one step, with nothing able to change in between:

```sql
update "Goal" set … where id = 1 and hash = '90406b…' returning *;
```

If no row comes back, either the goal has changed or it's gone.

Both write the record as the same JSON, and then hash it with SHA-256:

```json
{"amount":5000,"name":"Boat","notes":""}
```

It's canonical JSON, a published format ([RFC 8785](https://www.rfc-editor.org/rfc/rfc8785)) with only one way to write a record: names in order, and no extra spaces. Anyone can read it, and any language can parse it.

- **The model says which fields are in it.** There's no separate list.
- **Fields that only the store sets aren't in it,** such as an ID or a balance that a job works out. Nobody's edit can overwrite those, so a change to one is no reason to refuse an edit. It also means that a `saved` entity can be showing an old balance.
- **A field that never comes back isn't in it,** such as a password, so changing only that field isn't noticed.
- **A number has to say how many decimal places it has,** up to 6, and can have at most 15 digits in all. Past either one, databases don't write every number the way that JavaScript does.
- **SQLite can't hash text by itself.** The app gives it a function to do it each time it connects, and another tool can't read the column without one.

### What's sent when something is saved

This is a proposal. It starts with what the server has to find out before it can save anything:

1. **What should this goal be now?** The person knows, by filling in the form.
2. **Which version was that decided from?** The store knows, because it made the hash.
3. **Has this already been done?** The form knows, because it's making the attempt.

Each has a different source, so each is its own part of what's sent:

```json
{
  "record": { "id": "1", "name": "Car", "amount": 5000 },
  "startedFrom": "7d14…",
  "submissionID": "3f25…"
}
```

Three rules lead to that shape:

- **`record` holds only the model's fields.** `Goal.updateSchema` can then check it as it is, and refuse anything that isn't a field.
- **A `hash` always matches the record that it's in.** Here the record says "Car" and the hash was made when it said "Boat", so it isn't called `hash`, and it isn't in the record.
- **An operation takes one input, and knows nothing about HTTP.** The same operation runs from a page, a test, or the command line. So nothing goes in a header, or in a second argument, which the RPC service ignores.

**A create** has no `startedFrom`, because nothing came before it. **A delete** has the ID in place of the record. **A patch** has only the fields that change, and the values that they started with in place of the hash.

**A reply is only the record,** with its own hash in it, because there it does match. A list is an array of those, as it is now:

```json
{ "id": "1", "name": "Car", "amount": 5000, "hash": "c41f…" }
```

### How it goes through RPC and operations

1. **The page** calls `rpc.goal.update({ record, startedFrom, submissionID })`.
2. **The RPC service** finds the operation and passes that along as its one input. It doesn't change.
3. **The operation** has the same steps for every model:

```javascript
static update = operation(
  validateSubmission(Goal.updateSchema), // the three parts, and the record
  saveOnce(saveGoalUpdate),              // unless this submission was saved
  validateWithSchema(Goal.outputSchema),
);
```

4. **The database** saves the row only if `hash` is still `startedFrom`, and gives back the new row.

`saveOnce()` needs a table of submissions, with each ID and the reply it got. The reply is written in the same transaction as the goal, so there can't be one without the other.

**When it can't be saved,** the operation throws an error that's meant for the caller, which already gets back to the page the same way that `NotFoundError` does:

- **A wrong value:** the schema's error, with a list.
- **Out of date:** a new `OutOfDateError`, which holds the newer record.
- **Already gone:** `NotFoundError`.

**When there's no reply at all,** the entity is `unconfirmed`, and the page sends the same three parts again.

### What an entity holds in a browser

The person's values are the entity's own. Everything about saving is together in one place, `storage`:

```
goal
├─ name: "Car"                what the person sees and changes
├─ amount: 5000
├─ hash: "c41f…"              matches the values above
├─ errors                     what's wrong with the values above
└─ storage                    everything about saving
   ├─ state: "submitting"
   ├─ record                  the last one that the store sent, and its hash
   │  └─ { id: "1", name: "Boat", amount: 5000, hash: "7d14…" }
   ├─ submission              what's being sent now, or null
   │  └─ { id: "3f25…", operation: "update", record: { … } }
   └─ newer                   the store's record, when this is out of date
```

That also leaves the rest of the names free for fields, such as an address that has a `state`.

What's sent comes straight from there: `submission.record`, `storage.record.hash`, and `submission.id`.

### Recovering in a form

When an update is refused as out of date, the reply has the newer record. The form compares it with the one it started from:

- **None of the values are different.** This happens when a new version of the app comes out while a form is open, because a new field changes the hash. The form starts from the newer record and sends again, once, and nobody notices.
- **Something is different.** The form keeps what was typed, fills in what changed elsewhere, points it out, and waits for another save.

**A patch can be saved when nothing it touches has changed.** It sends the values that its fields started with, and those are compared instead of the whole hash. It's refused when a field was changed in both places to different values, or when a field that shares a rule with one of its fields has changed, such as the other of two dates.

[A small version](../fields/entity-states.js) works, with [tests](../fields/entity-states.test.js), and so does [saving from a form](../fields/save-from-form.js). The hash is in [`computed-hash.js`](../fields/computed-hash.js), with [tests](../fields/computed-hash.test.js) that compare it on random records in Postgres, SQLite, and JavaScript. Patches are in [`patch-conflicts.js`](../fields/patch-conflicts.js).

### Checking input

Input from a form or an API isn't a goal yet. Each operation has its own schema:

```javascript
Goal.createSchema.validate(input); // no ID allowed
Goal.updateSchema.validate(input); // ID required, and every field
Goal.patchSchema.validate(input);  // ID required, and at least one field
```

### Saving and reading

Saving and reading are two directions of one thing, a codec:

```javascript
const goalRows = rowCodec(Goal, postgres);

const row = goalRows.encode(goal);
const goal = goalRows.decode(row);
```

`encode()` checks the whole goal first, rules included. `decode()` gives back a goal, already checked. Encoding a goal and decoding the row always gives back the same goal.

A model has no `save()`, because it knows nothing about databases.

### Creating the tables

```javascript
createTables({ Goal, Account }, postgres); // SQL, as text
planMigration({ before, after, engine: postgres }); // SQL, as text
```

Neither one runs anything. They return SQL to read, save, and run.

## 2. What happens inside

Each process finds information somewhere, transforms it, and puts the result somewhere else. Two ideas keep them simple:

- **Every check is a function and a fact.** `maxLength(191)` holds a function that tests a value, and the fact `{ maxLength: 191 }`. JavaScript runs the function. Everything else, such as a table or a form, reads the fact.
- **There's one way to check.** `goal.errors`, every schema, and rows from the database all use the same process, [Check a value](#check-a-value).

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
  K --> L["Check a value"]
  L --> M[("A goal's values")]
  M --> N["Encode a row"]
  N --> J
  J --> O["Decode a row"]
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

### Check a value

Runs whenever a goal is checked, in every schema, and for each value in a row that was read.

- **Finds:** the value, and the field's functions.
- **Transforms:** first makes it the one value that has that meaning, so `null` in `notes` becomes `""`. Then runs every function on it.
- **Puts:** the value, or what's wrong with it, into the result of the check. The goal keeps what was assigned to it.

### Check the whole goal

Runs when something asks for `goal.errors`, and before a goal is saved.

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

### Convert to a row, and back

One codec does both. It's built from smaller ones, one for each kind of column, and the engine guide holds those beside the column's type:

```javascript
// In the guide for SQLite, which has no true or false
boolean: {
  type: "integer",
  encode: (value) => value ? 1 : 0,
  decode: (value) => value === 1,
},
```

The type and both directions are together because they're one decision. Choosing `integer` is what makes the other two necessary.

**Encode:**

- **Finds:** the goal's values, the facts, and the engine guide.
- **Transforms:** checks the whole goal, then encodes each value with the codec for its kind of column.
- **Puts:** a row, ready to save.

**Decode:**

- **Finds:** a row, the facts, and the engine guide.
- **Transforms:** decodes each value. Postgres returns an amount as the text `"6000.00"`, which becomes the number `6000`. An ID becomes text. Every value then goes through [Check a value](#check-a-value).
- **Puts:** a new goal.

Column names belong here too, such as `targetAmount` in a goal and `target_amount` in a row.

A few values only go one way. The database makes a new goal's ID, so `encode()` for a new goal has to work without one. A value that's worked out for a page, such as how much is saved so far, isn't part of the model, so it isn't in either direction.

## 3. Information and transformations

### Where information is kept

Some of this is written by someone, or saved. The rest is worked out from it, and is never edited.

**Written or saved:**

- **Definition.** The class in `goal.js`. One for each model.
- **Engine guide.** For each kind of column, its type in one database, and its codec. One for each engine, and the only place that knows about that engine.
- **A goal's values.** One set for each goal. They can be wrong until they're checked, and only checked ones are saved.
- **Rows.** What the database holds.

**Worked out:**

- **Model description.** Every field, with its functions and facts, and every rule. It can't change once it's made. Everything below comes from it, and nothing goes back to the class that was written.
- **Goal class.** What the app imports.
- **Schemas.** Up to four for each model.
- **Table description.** What each table holds, without naming a database. A copy is saved with each migration, because the next migration needs to know what was there before.

### What has to be written

- **`model(class)`** → Goal class. Reads the definition, then builds the class.
- **`checkValue(field, value)`** → a value, or errors. `goal.errors`, schemas, and rows all use it.
- **`checkRules(description, values)`** → nothing, or errors.
- **`schemaFor(description, operation)`** → schema.
- **`describeTables(descriptions)`** → table descriptions.
- **`createTables(tables, engine)`** → SQL.
- **`planMigration(before, after, engine)`** → SQL, or a question.
- **`rowCodec(Goal, engine)`** → `encode()`, which gives a row, and `decode()`, which gives a goal.

They depend on each other in one direction. The first five name no database. The last three use the engine guide, and none of the first five use them.

## What's left to decide

- **How the step is written.** This page uses `const Goal = model(class { … })`. There's only one thing called `Goal`, it's the one that works, and the step can't be forgotten. The cost is that the class has no name of its own in logs. [The other ways](turning-a-definition-into-a-model.md) include converting every model at once in `models.js`.
- **Whether `patch()` changes the goal or returns another one.** This page has it change the goal, the same as `goal.name = "Car"` does. If it returned another one, a line that ignored the result would do nothing, without an error.
- **Whether a step is still needed to turn a definition into a class.** It was there so that a property could check a value the moment it's assigned. A goal can now hold a wrong value, so checking can wait until something asks for `goal.errors`, and this can work without the step:

  ```javascript
  export class Goal extends Model {
    name = title();
  }
  ```

  What the step would still add is noticing a misspelled field or a changed ID on the line that did it, and turning `null` in notes into `""` right away. Without it, those happen when the goal is checked.

## What's built

- **In the prototype:** reading a definition, all four schemas, rules, table descriptions, SQL, migrations, and converting a row to a plain record.
- **In a small sample only:** the step that builds a class, and properties that check right away, in [`lifecycle.js`](../fields/lifecycle.js). Also the codec, in [`codec.js`](../fields/codec.js), which [saves and reads goals](../fields/codec.test.js) in Postgres and SQLite.
- **Not yet:** `goal.errors`, a goal that can start out wrong, database checks for web and email addresses, one shared `checkValue()`, column names that differ from field names, encoding a new goal that has no ID, and saving the table description with a migration.
