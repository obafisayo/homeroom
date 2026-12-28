import { asc, isNotNull } from "drizzle-orm";
import { CHAIN_START, hubPublicKey, type Proof, type Receipt, type Seal, signAsHub } from "../core/chain";
import { agents, events, type Hub, messages } from "./db";

type Entry = typeof events.$inferSelect;

/** Signed by the hub. The same entry always gives the same receipt, so nothing extra is stored. */
export const receiptFor = (hub: Hub, entry: Entry): Receipt =>
  signAsHub(
    {
      v: 1 as const,
      kind: "refusal" as const,
      at: entry.at,
      actorId: entry.actorId,
      action: entry.action,
      reasonCode: entry.reasonCode ?? "",
      entryHash: entry.hash,
    },
    hub.key,
  );

const sealOf = (hub: Hub, entries: Entry[]): Seal =>
  signAsHub(
    {
      v: 1 as const,
      kind: "seal" as const,
      entries: entries.length,
      lastHash: entries.at(-1)?.hash ?? CHAIN_START,
      at: hub.now(),
    },
    hub.key,
  );

/** The whole record, with what is needed to check it offline. It holds no student names or answers. */
export function buildProof(hub: Hub): Proof {
  const entries = hub.db.select().from(events).orderBy(asc(events.seq)).all();
  const everyone = hub.db.select().from(agents).orderBy(asc(agents.joinOrder)).all();
  const sent = hub.db.select().from(messages).where(isNotNull(messages.envelope)).all();
  return {
    v: 1,
    hubKey: hubPublicKey(hub.key),
    agents: everyone.map(({ id, displayName, publicKey }) => ({ id, name: displayName, publicKey })),
    entries,
    messages: sent.map((row) => row.envelope),
    receipts: entries.filter((entry) => entry.result === "refused").map((entry) => receiptFor(hub, entry)),
    seal: sealOf(hub, entries),
  };
}
