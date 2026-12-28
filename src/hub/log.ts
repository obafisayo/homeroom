import { desc, inArray } from "drizzle-orm";
import { CHAIN_START, hashEntry, type Receipt } from "../core/chain";
import { events, type Hub } from "./db";
import { receiptFor } from "./proof";

export type Reply =
  | { ok: true; data: unknown }
  | { ok: false; reasonCode: string; reason: string; receipt?: Receipt };

/** Thrown by an action that says no. Any other error is a bug and undoes everything. */
export class Refusal extends Error {
  constructor(
    readonly reasonCode: string,
    message: string,
  ) {
    super(message);
  }
}

type Entry = {
  actorId: string;
  action: string;
  reason: string;
  reasonCode?: string | null;
  contractId?: string | null;
  detail?: unknown;
  messageHash?: string | null;
};

/** Every entry carries the hash of the one before, so a later change cannot go unnoticed. */
function write(hub: Hub, result: "done" | "refused", entry: Entry) {
  const last = hub.db.select({ hash: events.hash }).from(events).orderBy(desc(events.seq)).limit(1).get();
  const row = {
    ...{ at: hub.now(), result, actorId: entry.actorId, action: entry.action, reason: entry.reason },
    ...{ reasonCode: entry.reasonCode ?? null, contractId: entry.contractId ?? null },
    ...{ detail: entry.detail ?? null, messageHash: entry.messageHash ?? null },
    prevHash: last?.hash ?? CHAIN_START,
  };
  return hub.db
    .insert(events)
    .values({ ...row, hash: hashEntry(row) })
    .returning()
    .get();
}

export function logDone(hub: Hub, entry: Entry): void {
  write(hub, "done", entry);
}

export function refuse(hub: Hub, entry: Entry & { reasonCode: string }): Reply {
  const saved = write(hub, "refused", entry);
  return { ok: false, reasonCode: entry.reasonCode, reason: entry.reason, receipt: receiptFor(hub, saved) };
}

/** Read from the log, so the switch and its history can never disagree. */
export function isStopped(hub: Hub): boolean {
  const last = hub.db
    .select()
    .from(events)
    .where(inArray(events.action, ["STOP_ALL", "RESUME_ALL"]))
    .orderBy(desc(events.seq))
    .limit(1)
    .get();
  return last?.action === "STOP_ALL";
}
