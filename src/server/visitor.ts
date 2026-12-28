import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { cookies, headers } from "next/headers";
import { KEY_FOLDER, loadKeys } from "../agents/keys";
import { llmFromEnv } from "../agents/llm";
import { joinTeam, type Member, type Team } from "../agents/team";
import type { NewClass } from "../core/new-class";
import type { OwnPhoto } from "../core/studio/own-photo";
import { type Hub, OldNetwork, type TaskSkill } from "../hub/db";
import type { AnswerEdit } from "../hub/jobs";
import { CAST, GUESSER, GUESTS, invitedGuests, openNetwork, SPECIALISTS } from "../hub/seed";
import { HttpError, tooMany } from "./http";
import { LIMITS } from "./limits";
import { addressOf, isHttps } from "./proxy";
import type { StressResult } from "./stress";

const COOKIE = "homeroom";
const NETWORK_KEY = "the-network";
const FOLDER = join("data", "visitors");
const LIFE_MS = 6 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** `run` is the job being worked on in this process, if any. */
export type Run = {
  jobId: string;
  stop: AbortController;
  /** One for each agent, so a person can pause one and leave the rest working. */
  agents: Map<string, AbortController>;
  active: boolean;
  problem: string | null;
  /** Lets a guest who joins in the middle of a job take work on it. */
  add: (id: string, member: Member) => void;
};
export type Visitor = {
  id: string;
  hub: Hub;
  team: Team;
  run: Run | null;
  lab: AbortController | null;
  /** Tasks pinned to the board that have not started. */
  queue?: {
    id: string;
    classNumber: number;
    edits?: AnswerEdit[];
    made?: NewClass;
    task?: TaskSkill;
    photo?: OwnPhoto;
  }[];
  /** Why a job could not finish, by job. */
  problems?: Map<string, string>;
  /** What the hub answered to each stress test, newest first. */
  stamps?: StressResult[];
  /** Set while an agent is answering the teacher. */
  asking?: AbortController | null;
};

// Next.js reloads modules while developing, and open databases must survive that.
const store = globalThis as typeof globalThis & { homeroomVisitors?: Map<string, Promise<Visitor>> };
store.homeroomVisitors ??= new Map();
const visitors = store.homeroomVisitors;

const keyFile = (id: string) => join(KEY_FOLDER, `${id}.json`);
const deleteNetwork = (id: string) => {
  for (const end of ["", "-wal", "-shm"]) rmSync(join(FOLDER, `${id}.sqlite${end}`), { force: true });
};

async function open(id: string): Promise<Visitor> {
  mkdirSync(FOLDER, { recursive: true });
  // Without their keys the agents can never sign again, so that network is of no use. Start a new one.
  if (!existsSync(keyFile(id))) deleteNetwork(id);
  const names = [...CAST, ...GUESTS, GUESSER, ...SPECIALISTS].map((member) => member.displayName);
  // The network's own signing key sits beside the agents' keys. Hub code is handed it, and never reads the file.
  const { [NETWORK_KEY]: networkKey, ...keys } = loadKeys(id, [...names, NETWORK_KEY]);
  const start = () => openNetwork(join(FOLDER, `${id}.sqlite`), undefined, networkKey);
  let hub: Hub;
  try {
    hub = start();
  } catch (error) {
    if (!(error instanceof OldNetwork)) throw error;
    deleteNetwork(id);
    hub = start();
  }
  const cast = [...CAST, ...invitedGuests(hub)];
  const team = await joinTeam({ hub, keys, llm: llmFromEnv(process.env), cast });
  return { id, hub, team, run: null, lab: null, queue: [], problems: new Map() };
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
    known?.asking?.abort();
    known?.hub.db.$client.close();
    visitors.delete(id);
    deleteNetwork(id);
    rmSync(keyFile(id), { force: true });
  }
}

/** The person making this request. Each has their own network, so nobody can affect anyone else. */
export async function currentVisitor({ create = false } = {}): Promise<Visitor> {
  const jar = await cookies();
  const given = jar.get(COOKIE)?.value ?? "";
  // Checked before it is used in a file path.
  const isKnown = UUID.test(given) && (visitors.has(given) || existsSync(join(FOLDER, `${given}.sqlite`)));
  // A restart can lose the file of someone who was here before. They get a fresh network under the same id,
  // so two requests sent at once still end up in the same place.
  const wasHere = UUID.test(given);
  if (!wasHere && !create) throw new HttpError(400, "Open the Homeroom page first.");
  const id = wasHere ? given : randomUUID();
  if (!isKnown) {
    const from = await headers();
    if (!LIMITS.newVisitors.take(addressOf(from))) throw tooMany();
    await sweep();
    jar.set(COOKIE, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps(from),
      path: "/",
      maxAge: LIFE_MS / 1000,
    });
  }
  let visitor = visitors.get(id);
  if (!visitor) {
    visitor = open(id);
    visitors.set(id, visitor);
    visitor.catch(() => visitors.delete(id));
  }
  return visitor;
}
