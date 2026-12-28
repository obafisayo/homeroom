import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { DataTier } from "./trust";

/**
 * A data permit, in the style of a macaroon. Each condition is sealed with the signature before it.
 * Anyone holding a permit can add a condition, but nobody can take one away without the network's secret.
 */
export const permitSchema = z.strictObject({
  id: z.string().min(1).max(64),
  conditions: z.array(z.string().max(100)).max(12),
  sig: z.string().length(64),
});
export type Permit = z.infer<typeof permitSchema>;

const seal = (key: string | Buffer, text: string) => createHmac("sha256", key).update(text).digest("hex");

export function issuePermit(secret: Buffer, id: string, conditions: string[]): Permit {
  const start: Permit = { id, conditions: [], sig: seal(secret, id) };
  return conditions.reduce(narrowPermit, start);
}

/** Needs no secret. The old signature becomes the key for the new one, so it cannot be worked out backwards. */
export function narrowPermit(permit: Permit, condition: string): Permit {
  return { ...permit, conditions: [...permit.conditions, condition], sig: seal(permit.sig, condition) };
}

export const PERMIT = {
  agent: (id: string) => `agent = ${id}`,
  contract: (id: string) => `contract = ${id}`,
  until: (time: number) => `until = ${time}`,
  totalsOnly: "view = totals",
};

type Use = { agentId: string; contractId: string; now: number };
export type PermitResult = { ok: true; most: DataTier } | { ok: false; why: string };

/** The most this permit allows. Every condition must hold, and one it does not know is a refusal. */
export function readPermit(secret: Buffer, permit: Permit, use: Use): PermitResult {
  const expected = issuePermit(secret, permit.id, permit.conditions).sig;
  if (!timingSafeEqual(Buffer.from(expected), Buffer.from(permit.sig)))
    return { ok: false, why: "The permit was changed or was not issued here" };
  let most: DataTier = "rows";
  for (const condition of permit.conditions) {
    const [name, value] = condition.split(" = ");
    if (condition === PERMIT.totalsOnly) most = "totals";
    else if (name === "agent" && value === use.agentId) continue;
    else if (name === "contract" && value === use.contractId) continue;
    else if (name === "until" && use.now <= Number(value)) continue;
    else return { ok: false, why: `The permit does not allow this: ${name}` };
  }
  return { ok: true, most };
}

const ORDER: DataTier[] = ["none", "totals", "rows"];
/** The smaller of what trust allows now and what the permit allows. */
export const lowerTier = (x: DataTier, y: DataTier): DataTier =>
  ORDER.indexOf(x) < ORDER.indexOf(y) ? x : y;
