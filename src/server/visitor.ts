import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { cookies, headers } from "next/headers";
import { KEY_FOLDER, loadKeys } from "../agents/keys";
import { llmFromEnv } from "../agents/llm";
import { joinTeam, type Team } from "../agents/team";
import type { Hub } from "../hub/db";
import { CAST, openNetwork } from "../hub/seed";
import { HttpError, tooMany } from "./http";
import { LIMITS } from "./limits";

const COOKIE = "homeroom";
const FOLDER = join("data", "visitors");
const LIFE_MS = 6 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** `run` is the job being worked on in this process, if any. */
export type Run = { jobId: string; stop: AbortController; active: boolean; problem: string | null };
export type Visitor = { id: string; hub: Hub; team: Team; run: Run | null; lab: AbortController | null };

// Next.js reloads modules while developing, and open databases must survive that.
const store = globalThis as typeof globalThis & { homeroomVisitors?: Map<string, Promise<Visitor>> };
store.homeroomVisitors ??= new Map();
const visitors = store.homeroomVisitors;

async function open(id: string): Promise<Visitor> {
  mkdirSync(FOLDER, { recursive: true });
  const hub = openNetwork(join(FOLDER, `${id}.sqlite`));
  const names = CAST.map((member) => member.displayName);
  const team = await joinTeam({ hub, keys: loadKeys(id, names), llm: llmFromEnv(process.env) });
  return { id, hub, team, run: null, lab: null };
}

/** Deletes visitors nobody has used for 6 hours. Only files named after a visitor are touched. */
async function sweep(): Promise<void> {
  if (!existsSync(FOLDER)) return;
  for (const file of readdirSync(FOLDER)) {
    const id = file.slice(0, 36);
    if (!UUID.test(id) || !file.endsWith(".sqlite")) continue;
    // Recent writes sit in the -wal file, so the newer of the two counts.
    const touched = [file, `${file}-wal`].map((name) => join(FOLDER, name)).filter(existsSync);
    if (touched.some((path) => Date.now() - statSync(path).mtimeMs < LIFE_MS)) continue;
    const known = await visitors.get(id);
    known?.run?.stop.abort();
    known?.lab?.abort();
    known?.hub.db.$client.close();
    visitors.delete(id);
    for (const end of ["", "-wal", "-shm"]) rmSync(join(FOLDER, `${file}${end}`), { force: true });
    rmSync(join(KEY_FOLDER, `${id}.json`), { force: true });
  }
}

/** The person making this request. Each has their own network, so nobody can affect anyone else. */
export async function currentVisitor({ create = false } = {}): Promise<Visitor> {
  const jar = await cookies();
  const given = jar.get(COOKIE)?.value ?? "";
  // Checked before it is used in a file path.
  const isKnown = UUID.test(given) && (visitors.has(given) || existsSync(join(FOLDER, `${given}.sqlite`)));
  if (!isKnown && !create) throw new HttpError(400, "Open the Homeroom page first.");
  const id = isKnown ? given : randomUUID();
  if (!isKnown) {
    const from = await headers();
    const address = from.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "local";
    if (!LIMITS.newVisitors.take(address)) throw tooMany();
    await sweep();
    const secure = from.get("x-forwarded-proto") === "https";
    jar.set(COOKIE, id, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: LIFE_MS / 1000 });
  }
  let visitor = visitors.get(id);
  if (!visitor) {
    visitor = open(id);
    visitors.set(id, visitor);
    visitor.catch(() => visitors.delete(id));
  }
  return visitor;
}
