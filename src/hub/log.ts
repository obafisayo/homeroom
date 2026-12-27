import { desc, inArray } from "drizzle-orm";
import { events, type Hub } from "./db";

export type Reply = { ok: true; data: unknown } | { ok: false; reasonCode: string; reason: string };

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
};

const write = (hub: Hub, result: "done" | "refused", entry: Entry) =>
  hub.db
    .insert(events)
    .values({ at: hub.now(), result, ...entry })
    .run();

export function logDone(hub: Hub, entry: Entry): void {
  write(hub, "done", entry);
}

export function refuse(hub: Hub, entry: Entry & { reasonCode: string }): Reply {
  write(hub, "refused", entry);
  return { ok: false, reasonCode: entry.reasonCode, reason: entry.reason };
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
