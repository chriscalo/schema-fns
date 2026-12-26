# The goals table in each database

Written by `createTables({ Goal }, postgres)`, and the same for `mysql` and `sqlite`. Every check has a name, so a migration can find it later.

## Postgres

```sql
create table "Goal" (
  "id" bigint generated always as identity primary key,
  "accountID" bigint not null,
  "name" varchar(191) not null,
  "startDate" date not null,
  "startAmount" numeric(15, 2) not null default 0,
  "targetDate" date not null,
  "targetAmount" numeric(15, 2) not null,
  "notes" varchar(1000) null,
  "createdOn" date not null,
  constraint "Goal_accountID_check" check ("accountID" >= 1 and "accountID" <= 2147483647),
  constraint "Goal_name_check" check (char_length("name") >= 1),
  constraint "Goal_startAmount_check" check ("startAmount" >= 0 and "startAmount" <= 9999999999999.99),
  constraint "Goal_targetAmount_check" check ("targetAmount" >= 0 and "targetAmount" <= 9999999999999.99),
  constraint "Goal_notes_check" check (char_length("notes") >= 1),
  constraint "Goal_endsAfterItStarts" check ("startDate" < "targetDate"),
  constraint "Goal_targetCoversStart" check ("startAmount" <= "targetAmount")
);
```

## MySQL

```sql
create table `Goal` (
  `id` bigint not null auto_increment primary key,
  `accountID` bigint not null,
  `name` varchar(191) not null,
  `startDate` date not null,
  `startAmount` numeric(15, 2) not null default 0,
  `targetDate` date not null,
  `targetAmount` numeric(15, 2) not null,
  `notes` varchar(1000) null,
  `createdOn` date not null,
  constraint `Goal_accountID_check` check (`accountID` >= 1 and `accountID` <= 2147483647),
  constraint `Goal_name_check` check (char_length(`name`) >= 1),
  constraint `Goal_startAmount_check` check (`startAmount` >= 0 and `startAmount` <= 9999999999999.99),
  constraint `Goal_targetAmount_check` check (`targetAmount` >= 0 and `targetAmount` <= 9999999999999.99),
  constraint `Goal_notes_check` check (char_length(`notes`) >= 1),
  constraint `Goal_endsAfterItStarts` check (`startDate` < `targetDate`),
  constraint `Goal_targetCoversStart` check (`startAmount` <= `targetAmount`)
);
```

## SQLite

```sql
create table "Goal" (
  "id" integer primary key autoincrement,
  "accountID" integer not null,
  "name" text not null,
  "startDate" text not null,
  "startAmount" real not null default 0,
  "targetDate" text not null,
  "targetAmount" real not null,
  "notes" text null,
  "createdOn" text not null,
  constraint "Goal_accountID_check" check ("accountID" >= 1 and "accountID" <= 2147483647),
  constraint "Goal_name_check" check (length("name") >= 1 and length("name") <= 191),
  constraint "Goal_startDate_check" check (date("startDate") = "startDate"),
  constraint "Goal_startAmount_check" check ("startAmount" >= 0 and "startAmount" <= 9999999999999.99 and round("startAmount", 2) = "startAmount"),
  constraint "Goal_targetDate_check" check (date("targetDate") = "targetDate"),
  constraint "Goal_targetAmount_check" check ("targetAmount" >= 0 and "targetAmount" <= 9999999999999.99 and round("targetAmount", 2) = "targetAmount"),
  constraint "Goal_notes_check" check (length("notes") >= 1 and length("notes") <= 1000),
  constraint "Goal_createdOn_check" check (date("createdOn") = "createdOn"),
  constraint "Goal_endsAfterItStarts" check ("startDate" < "targetDate"),
  constraint "Goal_targetCoversStart" check ("startAmount" <= "targetAmount")
) strict;
```
