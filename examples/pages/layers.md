# Who knows what

Saving a goal involves a page, a connection, a server, and a database. Each layer knows about its own concern, and hands the next one only what it needs.

## What someone building a page writes

```javascript
const goal = await goals.get(id);
goal.name = "Car";
await goals.save(goal);
```

That's all of it. `goals` is a store, and creating is the same: `await goals.save(new Goal({ name: "Boat" }))`. The page never sees a version, a hash, or a submission.

There are three things that a page may have to show, and each one is an error from `save()`:

- **Something's wrong with the values.** `goal.errors` says what, by field.
- **`ChangedElsewhereError`:** someone else changed it first. The goal already has their changes filled in beside what the person typed, and `error.fields` names them. Saving again saves it.
- **`NoReplyError`:** the connection was lost. Saving again is safe, and never saves it twice.

A page that wants to show more can ask the store: `goals.stateOf(goal)` is `new`, `changed`, `saving`, `unconfirmed`, `saved`, or `deleted`.

## The layers

```mermaid
flowchart TD
  P["Page<br/>changes a goal"] -->|"a Goal"| S["Page's store<br/>gets and saves goals"]
  S -->|"a message"| R["RPC<br/>carries messages"]
  R -->|"the same message"| O["Operation<br/>runs the app's own steps"]
  O -->|"a Goal"| D["Database store<br/>gets and saves goals"]
  D -->|"SQL"| B[("Database<br/>rows and hashes")]
```

### Goal

- **Knows:** its fields, its rules, what's wrong with it, and what the app can work out from it, such as how much is left to save.
- **Doesn't know:** that it can be saved.

### Page

- **Knows:** what to show, and what the person did.
- **Doesn't know:** how anything is saved, or whether a save creates or updates.

### Page's store

- **Knows:** what the server last sent, what's changed since, what's been submitted, and when to try again.
- **Doesn't know:** what's in a goal, beyond asking its model. It doesn't know what a version is made of either. It only hands it back.

### RPC

- **Knows:** how to get a message to an operation and bring back the reply, and whether one came.
- **Doesn't know:** what's in a message.

### Operation

- **Knows:** what the app does when a goal is saved, such as setting the date it was created. Its steps get a goal and return a goal.
- **Doesn't know:** where the goal came from, or how it's saved.

### Database store

- **Knows:** tables, SQL, transactions, that a version is a hash, and that submissions have a table.
- **Doesn't know:** that there's a page, or how the message got there.

**Both stores work the same way:** `list`, `get`, `save`, and `delete`. One saves through the server, and the other saves in the database.

## What's in a message

A goal, and what the two stores need to tell each other about it. The two are separate, because the second isn't about the goal:

```json
{
  "record": { "id": "1", "name": "Car", "targetAmount": 5000 },
  "metadata": { "version": "7d14…", "submissionID": "3f25…" }
}
```

- **`version`** is which one the change was made to. The database store makes it, and refuses to save over a different one.
- **`submissionID`** is which attempt this is. The page's store makes it, and the database store won't do the same one twice.

A reply has the same two parts. Only the stores read `metadata`.

## Where each thing is kept

- **In a goal:** its values, and nothing else.
- **In the page's store:** its notes about each goal: the last record, the version, and a submission that got no reply. They travel with the goal in memory, and only the store can read them.
- **On the server:** nothing, between requests.
- **In the database:** the rows, a `hash` column that it works out by itself, and a table of submissions with what each one saved.

## The version is a hash

The database works out a hash of the fields that someone can set, and changes it whenever the row changes. It compares and saves in one step, so nothing can change in between:

```sql
update "Goal" set … where id = 1 and hash = '7d14…' returning *;
```

JavaScript can work out the same hash for a store that isn't a database. Both write the record as the same YAML, and hash that with SHA-256:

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
- **SQLite can't hash text by itself.** The database store gives it a function to do it each time it connects.
- **Adding a field changes every hash.** If someone has a form open when that happens, the page's store sees that no value is different, and saves again by itself.

## The code

All of this runs, with [the same tests](../layers/layers.test.js) on Postgres and SQLite, through text in both directions:

- [`page-store.js`](../layers/page-store.js)
- [`rpc.js`](../layers/rpc.js)
- [`entity-operations.js`](../layers/entity-operations.js)
- [`database-store.js`](../layers/database-store.js)

**Not built yet:**

- Patches. [Finding conflicts in one](../fields/patch-conflicts.js) works by itself.
- What to do with old submissions. They could be deleted after a day or so.
- Two saves on one database connection at the same moment. Each request needs a connection of its own.
