// Real databases for the tests. Postgres and SQLite run inside Node.js. MySQL
// runs only when MYSQL_SOCKET says where to find a server that's safe to
// change: the tests drop tables. A test can have two databases open at once,
// the main one and a spare to compare it with.

import { DatabaseSync } from "node:sqlite";
import { PGlite } from "@electric-sql/pglite";
import { mysql, postgres, sqlite } from "#/tables.js";

export const databases = [
  { engine: postgres, open: openPostgres },
  { engine: sqlite, open: openSQLite },
  ...(process.env.MYSQL_SOCKET ? [{ engine: mysql, open: openMySQL }] : []),
];

export async function insert(database, engine, table, row) {
  const names = Object.keys(row).map(engine.quote).join(", ");
  const values = Object.values(row).map(engine.literal).join(", ");
  await database.run(
    `insert into ${engine.quote(table)} (${names}) values (${values});`,
  );
}

// Starting Postgres is slow, so each one is emptied and used again.
const startedPostgres = {};

async function openPostgres(name = "main") {
  startedPostgres[name] ??= new PGlite({
    // Read numbers and dates the way that the models write them.
    parsers: { 20: Number, 1700: Number, 1082: String },
  });
  const database = startedPostgres[name];
  await database.exec(
    "rollback; drop schema public cascade; create schema public;",
  );
  return {
    run: (sql) => database.exec(sql),
    query: async (sql) => {
      const results = await database.exec(sql);
      return results.flatMap(({ rows }) => rows);
    },
    describe() {
      return this.query(`
        select column_name as name, data_type || ' ' || is_nullable || ' ' ||
          coalesce(column_default, '') || ' ' ||
          coalesce(character_maximum_length::text, '') || ' ' ||
          coalesce(numeric_precision::text, '') || ' ' ||
          coalesce(numeric_scale::text, '') || ' ' || is_identity as details
        from information_schema.columns
        where table_schema = 'public'
        union all
        select conname, pg_get_constraintdef(oid) from pg_constraint
        where contype = 'c' and connamespace = 'public'::regnamespace
        order by name;
      `);
    },
    close: async () => {},
  };
}

async function openSQLite() {
  const database = new DatabaseSync(":memory:");
  return {
    run: async (sql) => database.exec(sql),
    query: async (sql) => {
      return splitStatements(sql).flatMap((statement) => {
        return database.prepare(statement).all().map((row) => ({ ...row }));
      });
    },
    describe() {
      return this.query("select name, sql from sqlite_master order by name;");
    },
    close: async () => database.close(),
  };
}

async function openMySQL(name = "main") {
  const { createConnection } = await import("mysql2/promise");
  const connection = await createConnection({
    socketPath: process.env.MYSQL_SOCKET,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: `${process.env.MYSQL_DATABASE}_${name}`,
    multipleStatements: true,
    dateStrings: true,
    decimalNumbers: true,
  });
  await dropTables();
  return {
    run: (sql) => connection.query(sql),
    query: async (sql) => {
      const rows = [];
      for (const statement of splitStatements(sql)) {
        const [ found ] = await connection.query(statement);
        rows.push(...found.map((row) => ({ ...row })));
      }
      return rows;
    },
    describe() {
      return this.query(`
        select column_name as name, concat_ws(' ', column_type, is_nullable,
          column_default, extra) as details
        from information_schema.columns where table_schema = database()
        union all
        select constraint_name, check_clause
        from information_schema.check_constraints
        where constraint_schema = database()
        order by name;
      `);
    },
    close: () => connection.end(),
  };
  
  async function dropTables() {
    const [ tables ] = await connection.query("show tables");
    for (const [ name ] of tables.map((row) => Object.values(row))) {
      await connection.query(`drop table \`${name}\``);
    }
  }
}

function splitStatements(sql) {
  return sql.split(/;\s*(?:\n|$)/).filter((statement) => statement.trim());
}
