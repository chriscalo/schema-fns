# The repository

An app gets its entities out of a repository and saves them back into it. It never has to know where they came from, or what happens after they're saved.

```javascript
const goal = await repository.get(Goal, id);
goal.name = "Car";
await repository.save(goal);
```

That's how a page works, and how a script in Node.js works. Creating is the same: `repository.save(new Goal({ name: "Boat" }))`. The rest is `repository.list(Goal)` and `repository.delete(goal)`.

## Making one

It's made once, in one file, and everything else imports it.

**In a browser,** it gets its records from the server:

```javascript
// ui/repository.js
export const repository = new Repository({ models, source: rpc });
```

**In Node.js,** it gets them from the database:

```javascript
// server/repository.js
export const repository = new Repository({ models, source: operations });
```

It's the same class, and [the same tests](../layers/layers.test.js) run on it in both places. Adding a model means adding it to `models`.

## When something can't be saved

There are three things that a page may have to show. Each is an error from `save()`:

- **Something's wrong with the values.** `goal.errors` says what, by field.
- **`ChangedElsewhereError`:** someone else changed it first. The goal already has their changes filled in beside what the person typed, and `error.fields` names them. Saving again saves it.
- **`NoReplyError`:** the connection was lost. Saving again is safe, and never saves it twice.

[One form component](../form/EntityForm.vue) handles all three for every model, so most pages don't handle any. [A page for creating and editing a goal](../form/GoalForm.vue) only lists its fields. A page that wants to show more can ask: `repository.stateOf(goal)` is `new`, `changed`, `saving`, `unconfirmed`, `saved`, or `deleted`.

## Behind it

```mermaid
flowchart TD
  P["Page<br/>changes a goal"] --> R["Repository<br/>in the browser"]
  N["Script<br/>changes a goal"] --> M["Repository<br/>in Node.js"]
  R --> C["RPC<br/>carries messages"]
  C --> O["Operations<br/>run the app's own steps"]
  M --> O
  O --> D["Database records<br/>read and write rows"]
  D --> B[("Database")]
```

Each part has one concern:

- **A goal** knows its fields, its rules, and what's wrong with it. It doesn't know that it can be saved.
- **The repository** knows what each entity was when it was last saved, what's changed since, and when to try again. It doesn't know where the records are.
- **RPC** knows how to carry a message and whether a reply came. It doesn't know what's in one.
- **Operations** know what the app does when a goal is saved, such as setting the date it was created. They get a whole goal, and don't know who sent it.
- **Database records** know SQL, that a version is a hash, and that submissions have a table. They don't know who's asking.

**The last three are all the same shape:** `list`, `get`, `create`, `update`, and `delete`, with messages in and out. That's why a repository works with any of them, and why another could take their place, such as one that keeps records in memory for a test.

## What's in a message

The record, and what the repository and the database need to tell each other about it. The two are separate, because the second isn't about the goal:

```json
{
  "record": { "id": "1", "name": "Car", "targetAmount": 5000 },
  "metadata": { "version": "7d14…", "submissionID": "3f25…" }
}
```

- **`version`** is which one the change was made to. The database makes it, and an update to a different one is refused.
- **`submissionID`** is which attempt this is. The repository makes it, and the same one is never done twice.

A reply has the same two parts, without a submission.

## Where each thing is kept

- **In a goal:** its values, and nothing else.
- **In the repository:** its notes about each goal, which are the last record, the version, and a submission that got no reply. They stay with the goal in memory, and only the repository reads them.
- **On the server:** nothing, between requests.
- **In the database:** the rows, a `hash` column that it works out by itself, and a table of submissions with what each one saved.

## The version is a hash

The database works out a hash of the fields that someone can set, and changes it whenever the row changes. It compares and saves in one step, so nothing can change in between:

```sql
update "Goal" set … where id = 1 and hash = '7d14…' returning *;
```

JavaScript can work out the same hash, for records that aren't in a database. Both write the record as the same YAML, and hash that with SHA-256:

```yaml
name: "Car"
notes: ""
startDate: "2027-01-01"
targetAmount: 5000
```

YAML has many ways to write the same value, and no standard one for hashing, so this always uses one: fields in the order of their names, and each value the way that JSON writes it. It's still YAML that any parser can read.

- **The model says which fields are in it.** IDs, and values that only the server sets, aren't: nobody's edit can overwrite those.
- **A field that never comes back isn't in it,** such as a password, so changing only that field isn't noticed.
- **A number has to say how many decimal places it has,** up to 6, and can have at most 15 digits in all. Past either one, databases don't write every number the way that JavaScript does.
- **SQLite can't hash text by itself.** The app gives it a function to do it each time it connects.
- **Adding a field changes every hash.** If someone has a form open when that happens, the repository sees that no value is different, and saves again by itself.

## The code

All of this runs on Postgres and SQLite:

- [`repository.js`](../layers/repository.js)
- [`rpc.js`](../layers/rpc.js)
- [`operations.js`](../layers/operations.js)
- [`database.js`](../layers/database.js)

**Not built yet:**

- Patches. [Finding conflicts in one](../fields/patch-conflicts.js) works by itself.
- What to do with old submissions. They could be deleted after a day or so.
- Two saves on one database connection at the same moment. Each request needs a connection of its own.
