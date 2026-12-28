import { createHash, createPublicKey, type KeyObject, sign, verify } from "node:crypto";
import canonicalize from "canonicalize";
import { agentIdFor, type Envelope, parseEnvelope, verifyEnvelope, writePublicKey } from "./envelope";

/** What the first entry points back to. */
export const CHAIN_START = "0".repeat(64);

export type ChainEntry = {
  seq: number;
  at: number;
  actorId: string;
  action: string;
  reason: string;
  result: string;
  reasonCode: string | null;
  contractId: string | null;
  detail: unknown;
  /** The fingerprint of the signed message behind this entry, or null if there was none. */
  messageHash: string | null;
  prevHash: string;
  hash: string;
};

const fingerprint = (value: unknown) =>
  createHash("sha256")
    .update(canonicalize(value) ?? "")
    .digest("hex");

/** Covers every field and the entry before, so changing anything changes every hash after it. */
export function hashEntry({
  hash: _,
  seq: __,
  ...rest
}: Omit<ChainEntry, "hash" | "seq"> & Partial<ChainEntry>) {
  // Through JSON first, so the hash is the same before saving and after reading back.
  return fingerprint(JSON.parse(JSON.stringify(rest)));
}
export const hashMessage = (message: unknown): string => fingerprint(message);

/** The hub's signed word that its record ended here. Anyone who keeps one can spot a later rewrite. */
export type Seal = { v: 1; kind: "seal"; entries: number; lastHash: string; at: number; sig: string };
/** Proof that the hub refused something, for the agent that was refused. */
export type Receipt = {
  v: 1;
  kind: "refusal";
  at: number;
  actorId: string;
  action: string;
  reasonCode: string;
  entryHash: string;
  sig: string;
};
type Signed = { sig: string };

const bytesOf = ({ sig: _, ...rest }: Partial<Signed>) => Buffer.from(canonicalize(rest) ?? "");
export const signAsHub = <T extends object>(statement: T, key: KeyObject): T & Signed => ({
  ...statement,
  sig: sign(null, bytesOf(statement), key).toString("base64url"),
});

export function verifyHub(statement: Signed, hubKey: string): boolean {
  try {
    const key = createPublicKey({ key: Buffer.from(hubKey, "base64url"), format: "der", type: "spki" });
    return verify(null, bytesOf(statement), key, Buffer.from(statement.sig, "base64url"));
  } catch {
    return false;
  }
}

export const hubPublicKey = (key: KeyObject) => writePublicKey(createPublicKey(key));

export type Proof = {
  v: 1;
  hubKey: string;
  agents: { id: string; name: string; publicKey: string }[];
  entries: ChainEntry[];
  messages: unknown[];
  receipts: Receipt[];
  seal: Seal;
};
export type Check = { name: string; ok: boolean; found: string };

/** The first entry that does not follow from the one before, or null if the whole chain holds. */
export function firstBreak(entries: ChainEntry[]): number | null {
  let previous = CHAIN_START;
  for (const entry of entries) {
    if (entry.prevHash !== previous || hashEntry(entry) !== entry.hash) return entry.seq;
    previous = entry.hash;
  }
  return null;
}

/** Checks a downloaded proof with no network and no trust in the hub's word. */
export function checkProof(proof: Proof): Check[] {
  const { entries, messages, receipts, seal, hubKey, agents } = proof;
  const broken = firstBreak(entries);
  const last = entries.at(-1)?.hash ?? CHAIN_START;
  const keys = new Map(agents.map((agent) => [agent.id, agent.publicKey]));
  const recorded = new Set(entries.map((entry) => entry.messageHash));
  const real = (raw: unknown) => {
    const message: Envelope | null = parseEnvelope(raw);
    const key = keys.get(message?.keyId ?? "");
    return (
      !!message &&
      !!key &&
      agentIdFor(key) === message.keyId &&
      verifyEnvelope(message, key) &&
      recorded.has(hashMessage(message))
    );
  };
  const kept = new Set(messages.map(hashMessage));
  const missing = [...recorded].filter((hash) => hash !== null && !kept.has(hash)).length;
  const badMessages = messages.filter((message) => !real(message)).length;
  const refused = new Map(entries.filter((e) => e.result === "refused").map((e) => [e.hash, e]));
  const badReceipts = receipts.filter((receipt) => {
    const entry = refused.get(receipt.entryHash);
    const same = entry?.reasonCode === receipt.reasonCode && entry.actorId === receipt.actorId;
    return !same || entry.action !== receipt.action || !verifyHub(receipt, hubKey);
  }).length;
  const sealed = verifyHub(seal, hubKey) && seal.entries === entries.length && seal.lastHash === last;
  return [
    {
      name: "Every entry follows from the one before",
      ok: broken === null,
      found: broken === null ? `${entries.length} entries` : `Changed or missing at entry ${broken}`,
    },
    {
      name: "The network's seal matches the last entry",
      ok: sealed,
      found: sealed ? last.slice(0, 16) : "The seal does not match",
    },
    {
      name: "Every agent message was signed by that agent",
      ok: badMessages + missing === 0,
      found:
        badMessages + missing === 0
          ? `${messages.length} messages`
          : `${badMessages} bad, ${missing} missing`,
    },
    {
      name: "Every refusal has a signed receipt",
      ok: badReceipts === 0 && receipts.length === refused.size,
      found: badReceipts ? `${badReceipts} bad` : `${receipts.length} of ${refused.size}`,
    },
  ];
}
