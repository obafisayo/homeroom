import Database from "better-sqlite3";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { expect, test } from "vitest";

test("Drizzle can query SQLite", () => {
  const sqlite = new Database(":memory:");
  const row = drizzle(sqlite).get<{ total: number }>(
    sql`select 1 + 1 as total`,
  );
  expect(row.total).toBe(2);
  sqlite.close();
});
