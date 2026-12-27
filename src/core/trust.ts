export const START_TRUST = 50;
export const MAX_TRUST = 95;
/** Below this an agent is not hired. A human reset brings it back to exactly here. */
export const HIRE_LINE = 40;
export const QUARANTINE_LINE = 25;
/** The most an agent can ever earn from one counterpart owner. */
export const OWNER_CAP = 8;

export const POINTS = {
  passed: 4,
  failed: -20,
  neverDelivered: -10,
  impersonation: -30,
} as const;

export type DataTier = "rows" | "totals" | "none";

/** Trust is always worked out from the sum of events, never stored. */
export function trustFromSum(sum: number): number {
  return Math.min(MAX_TRUST, Math.max(0, START_TRUST + sum));
}

/** Points for passed work, given what this owner's jobs have already earned the agent. */
export function pointsForPass(alreadyEarned: number): number {
  return Math.max(0, Math.min(POINTS.passed, OWNER_CAP - alreadyEarned));
}

/** Uses the raw sum, because trust itself stops at 0 and would hide how far down it is. */
export function pointsForReset(sum: number): number {
  return HIRE_LINE - START_TRUST - sum;
}

export function dataTier(trust: number): DataTier {
  if (trust >= HIRE_LINE) return "rows";
  return trust >= QUARANTINE_LINE ? "totals" : "none";
}
