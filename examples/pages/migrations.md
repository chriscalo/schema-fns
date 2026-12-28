# Migrations, by example

Each migration compares the tables that the models needed last time, saved in the repo as JSON, with what they need now. It writes the SQL to a file to be read before it runs.

On disk it would look like this, in the folders that Viaticus has now:

```
migrations/
  20261226T193000Z Rename Goal.amount/
    apply.sql
    unapply.sql
    rows-to-fix.sql  (only if needed)
    tables.json      (what the models need now)
```

When the models can't say what to do with saved data, it stops and asks. The answer goes in the migration.

## Add text that can be left empty

```javascript
before: model({
  fields: { id: identifier(digits()), name: title() },
}),
after: model({
  fields: {
    id: identifier(digits()),
    name: title(),
    notes: text(maxLength(1000), defaultsTo("")),
  },
}),
```

To apply it:

```sql
begin;

alter table "Goal"
  add column "notes" varchar(1000) not null default '';

commit;
```

To undo it:

```sql
begin;

alter table "Goal"
  drop column "notes";

commit;
```

## Add a field that can be null

```javascript
before: model({
  fields: { id: identifier(digits()), name: title() },
}),
after: model({
  fields: {
    id: identifier(digits()),
    name: title(),
    finishedOn: date(optional()),
  },
}),
```

To apply it:

```sql
begin;

alter table "Goal"
  add column "finishedOn" date null;

commit;
```

To undo it:

```sql
begin;

alter table "Goal"
  drop column "finishedOn";

commit;
```

## Add a required field

```javascript
before: model({
  fields: { id: identifier(digits()), name: title() },
}),
after: model({
  fields: {
    id: identifier(digits()),
    name: title(),
    priority: count(min(1)),
  },
}),
```

It stops and asks:

> Goal.priority is required, and rows that are already saved may not have one. What should they get? fill: { "Goal.priority": … }

The answer:

```javascript
answer: { fill: { "Goal.priority": 3 } },
```

To apply it:

```sql
begin;

alter table "Goal"
  add column "priority" bigint null;

update "Goal" set "priority" = 3;

alter table "Goal"
  alter column "priority" set not null,
  add constraint "Goal_priority_check" check ("priority" >= 1 and "priority" <= 2147483647);

commit;
```

To undo it:

```sql
begin;

alter table "Goal"
  drop constraint "Goal_priority_check";

alter table "Goal"
  drop column "priority";

commit;
```

## Add a field with a default

```javascript
before: model({
  fields: { id: identifier(digits()), name: title() },
}),
after: model({
  fields: {
    id: identifier(digits()),
    name: title(),
    startAmount: money(min(0), defaultsTo(0)),
  },
}),
```

To apply it:

```sql
begin;

alter table "Goal"
  add column "startAmount" numeric(15, 2) not null default 0;

alter table "Goal"
  add constraint "Goal_startAmount_check" check ("startAmount" >= 0 and "startAmount" <= 9999999999999.99);

commit;
```

To undo it:

```sql
begin;

alter table "Goal"
  drop constraint "Goal_startAmount_check";

alter table "Goal"
  drop column "startAmount";

commit;
```

## Rename a field

```javascript
before: model({
  fields: { id: identifier(digits()), name: title(), amount: money(min(0)) },
}),
after: model({
  fields: {
    id: identifier(digits()),
    name: title(),
    targetAmount: money(min(0)),
  },
}),
```

It stops and asks:

> Goal.amount is gone, and targetAmount is new. Was amount renamed or deleted? renamed: { "Goal.amount": "targetAmount" } or deleted: ["Goal.amount"]

The answer:

```javascript
answer: { renamed: { "Goal.amount": "targetAmount" } },
```

To apply it:

```sql
begin;

alter table "Goal"
  drop constraint "Goal_amount_check";

alter table "Goal" rename column "amount" to "targetAmount";

alter table "Goal"
  add constraint "Goal_targetAmount_check" check ("targetAmount" >= 0 and "targetAmount" <= 9999999999999.99);

commit;
```

To undo it:

```sql
begin;

alter table "Goal"
  drop constraint "Goal_targetAmount_check";

alter table "Goal" rename column "targetAmount" to "amount";

alter table "Goal"
  add constraint "Goal_amount_check" check ("amount" >= 0 and "amount" <= 9999999999999.99);

commit;
```

## Lower a limit

```javascript
before: model({
  fields: { id: identifier(digits()), name: title() },
}),
after: model({
  fields: { id: identifier(digits()), name: title(maxLength(20)) },
}),
```

Before it runs, this has to find nothing:

```sql
select 'Goal.name is longer than 20' as problem, "id" as id
from "Goal"
where char_length("name") > 20;
```

To apply it:

```sql
begin;

alter table "Goal"
  alter column "name" type varchar(20);

commit;
```

To undo it:

```sql
begin;

alter table "Goal"
  alter column "name" type varchar(191);

commit;
```

## Make an optional field required

```javascript
before: model({
  fields: {
    id: identifier(digits()),
    name: title(),
    notes: text(maxLength(1000), optional()),
  },
}),
after: model({
  fields: {
    id: identifier(digits()),
    name: title(),
    notes: text(maxLength(1000)),
  },
}),
```

It stops and asks:

> Goal.notes is required, and rows that are already saved may not have one. What should they get? fill: { "Goal.notes": … }

The answer:

```javascript
answer: { fill: { "Goal.notes": "None yet" } },
```

To apply it:

```sql
begin;

update "Goal" set "notes" = 'None yet'
where "notes" is null;

alter table "Goal"
  alter column "notes" set not null;

commit;
```

To undo it:

```sql
begin;

alter table "Goal"
  alter column "notes" drop not null;

commit;
```

## Delete a field

```javascript
before: model({
  fields: {
    id: identifier(digits()),
    name: title(),
    color: choice(["red", "blue"], optional()),
  },
}),
after: model({
  fields: { id: identifier(digits()), name: title() },
}),
```

It stops and asks:

> Goal.color is gone. Should its data be deleted? deleted: ["Goal.color"]

The answer:

```javascript
answer: { deleted: ["Goal.color"] },
```

To apply it:

```sql
begin;

alter table "Goal"
  drop constraint "Goal_color_check";

alter table "Goal"
  drop column "color";

commit;
```

To undo it:

```sql
-- This can't bring back what Goal.color held.
begin;

alter table "Goal"
  add column "color" text null;

alter table "Goal"
  add constraint "Goal_color_check" check ("color" in ('red', 'blue'));

commit;
```

## Add a rule between fields

```javascript
before: model({
  fields: {
    id: identifier(digits()),
    startDate: date(),
    targetDate: date(),
  },
}),
after: model({
  fields: {
    id: identifier(digits()),
    startDate: date(),
    targetDate: date(),
  },
  rules: {
    endsAfterItStarts: dateOrderRule("startDate", "targetDate"),
  },
}),
```

Before it runs, this has to find nothing:

```sql
select 'Goal breaks endsAfterItStarts' as problem, "id" as id
from "Goal"
where not ("startDate" < "targetDate");
```

To apply it:

```sql
begin;

alter table "Goal"
  add constraint "Goal_endsAfterItStarts" check ("startDate" < "targetDate");

commit;
```

To undo it:

```sql
begin;

alter table "Goal"
  drop constraint "Goal_endsAfterItStarts";

commit;
```

## Replace a field with one worked out from it

```javascript
before: model({
  fields: {
    id: identifier(digits()),
    name: title(),
    yearlyAmount: money(min(0)),
  },
}),
after: model({
  fields: {
    id: identifier(digits()),
    name: title(),
    monthlyAmount: money(min(0)),
  },
}),
```

It stops and asks:

> Goal.yearlyAmount is gone, and monthlyAmount is new. Was yearlyAmount renamed or deleted? renamed: { "Goal.yearlyAmount": "monthlyAmount" } or deleted: ["Goal.yearlyAmount"]

The answer:

```javascript
answer: {
  deleted: ["Goal.yearlyAmount"],
  fill: {
    "Goal.monthlyAmount": fromField("yearlyAmount", (amount) => {
      return `round(${amount} / 12, 2)`;
    }),
  },
},
```

To apply it:

```sql
begin;

alter table "Goal"
  drop constraint "Goal_yearlyAmount_check",
  add column "monthlyAmount" numeric(15, 2) null;

update "Goal" set "monthlyAmount" = round("yearlyAmount" / 12, 2);

alter table "Goal"
  drop column "yearlyAmount",
  alter column "monthlyAmount" set not null,
  add constraint "Goal_monthlyAmount_check" check ("monthlyAmount" >= 0 and "monthlyAmount" <= 9999999999999.99);

commit;
```

It can't be undone, except from a backup: the deleted field was required, and its values are gone.

## Several changes at once

```javascript
before: model({
  fields: {
    id: identifier(digits()),
    title: title(),
    begins: date(),
    ends: date(),
    amount: money(min(0)),
    color: choice(["red", "blue"], optional()),
  },
  rules: { endsAfterItStarts: dateOrderRule("begins", "ends") },
}),
after: model({
  fields: {
    id: identifier(digits()),
    name: title(maxLength(100)),
    startDate: date(),
    targetDate: date(),
    targetAmount: money(min(0)),
    createdOn: date(outputOnly()),
  },
  rules: { endsAfterItStarts: dateOrderRule("startDate", "targetDate") },
}),
```

It stops and asks:

> Goal.title is gone, and name is new. Was title renamed or deleted? renamed: { "Goal.title": "name" } or deleted: ["Goal.title"]
>
> Goal.begins is gone. Was it renamed to one of the new ones (startDate, targetDate, createdOn) or deleted? renamed: { "Goal.begins": … } or deleted: ["Goal.begins"]
>
> Goal.ends is gone. Was it renamed to one of the new ones (startDate, targetDate, createdOn) or deleted? renamed: { "Goal.ends": … } or deleted: ["Goal.ends"]
>
> Goal.amount is gone, and targetAmount is new. Was amount renamed or deleted? renamed: { "Goal.amount": "targetAmount" } or deleted: ["Goal.amount"]
>
> Goal.color is gone, and name is new. Was color renamed or deleted? renamed: { "Goal.color": "name" } or deleted: ["Goal.color"]

The answer:

```javascript
answer: {
  renamed: {
    "Goal.title": "name",
    "Goal.begins": "startDate",
    "Goal.ends": "targetDate",
    "Goal.amount": "targetAmount",
  },
  deleted: ["Goal.color"],
  fill: { "Goal.createdOn": fromField("begins", (begins) => begins) },
},
```

Before it runs, this has to find nothing:

```sql
select 'Goal.name is longer than 100' as problem, "id" as id
from "Goal"
where char_length("title") > 100;
```

To apply it:

```sql
begin;

alter table "Goal"
  drop constraint "Goal_title_check",
  drop constraint "Goal_amount_check",
  drop constraint "Goal_color_check",
  drop constraint "Goal_endsAfterItStarts",
  add column "createdOn" date null;

update "Goal" set "createdOn" = "begins";

alter table "Goal" rename column "title" to "name";

alter table "Goal" rename column "begins" to "startDate";

alter table "Goal" rename column "ends" to "targetDate";

alter table "Goal" rename column "amount" to "targetAmount";

alter table "Goal"
  drop column "color",
  alter column "createdOn" set not null,
  alter column "name" type varchar(100),
  add constraint "Goal_name_check" check (char_length("name") >= 1),
  add constraint "Goal_targetAmount_check" check ("targetAmount" >= 0 and "targetAmount" <= 9999999999999.99),
  add constraint "Goal_endsAfterItStarts" check ("startDate" < "targetDate");

commit;
```

To undo it:

```sql
-- This can't bring back what Goal.color held.
begin;

alter table "Goal"
  drop constraint "Goal_name_check",
  drop constraint "Goal_targetAmount_check",
  drop constraint "Goal_endsAfterItStarts",
  add column "color" text null;

alter table "Goal" rename column "name" to "title";

alter table "Goal" rename column "startDate" to "begins";

alter table "Goal" rename column "targetDate" to "ends";

alter table "Goal" rename column "targetAmount" to "amount";

alter table "Goal"
  drop column "createdOn",
  alter column "title" type varchar(191),
  add constraint "Goal_title_check" check (char_length("title") >= 1),
  add constraint "Goal_amount_check" check ("amount" >= 0 and "amount" <= 9999999999999.99),
  add constraint "Goal_color_check" check ("color" in ('red', 'blue')),
  add constraint "Goal_endsAfterItStarts" check ("begins" < "ends");

commit;
```

## The same change in MySQL and SQLite

This is "Add a required field" again. MySQL can't undo a migration that fails partway, so the file says so. SQLite can't change a column or a check, so the table is copied into a new one.

### MySQL

```sql
-- If one of these fails, the ones before it stay.

alter table `Goal`
  add column `priority` bigint null;

update `Goal` set `priority` = 3;

alter table `Goal`
  modify column `priority` bigint not null,
  add constraint `Goal_priority_check` check (`priority` >= 1 and `priority` <= 2147483647);
```

### SQLite

```sql
begin;

create table "new_Goal" (
  "id" integer primary key autoincrement,
  "name" text not null,
  "priority" integer not null,
  constraint "Goal_name_check" check (length("name") >= 1 and length("name") <= 191),
  constraint "Goal_priority_check" check ("priority" >= 1 and "priority" <= 2147483647)
) strict;

insert into "new_Goal"
  ("id", "name", "priority")
select "id", "name", 3
from "Goal";

delete from sqlite_sequence where name = 'new_Goal';

update sqlite_sequence set name = 'new_Goal' where name = 'Goal';

drop table "Goal";

alter table "new_Goal" rename to "Goal";

commit;
```
