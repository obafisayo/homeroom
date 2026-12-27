import { mkdirSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Phase 0 only: proves an API route can open a SQLite file. Phase 5 replaces the body. */
export function GET() {
  const folder = path.join(process.cwd(), "data");
  mkdirSync(folder, { recursive: true });
  const db = new Database(path.join(folder, "setup.sqlite"));
  try {
    db.pragma("user_version = 1"); // a real write, so a read-only disk fails here
    const row = db.prepare("select sqlite_version() as version").get();
    return Response.json({ ok: true, sqlite: row });
  } finally {
    db.close();
  }
}
