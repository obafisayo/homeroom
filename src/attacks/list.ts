import type { Llm } from "../agents/llm";
import { badWork } from "./bad-work";
import { fakeReviews } from "./fake-reviews";
import { impersonation } from "./impersonation";
import type { AttackResult } from "./report";

/** The names used by npm run attack:<name>. */
export const ATTACKS: Record<string, (llm: Llm, signal?: AbortSignal) => Promise<AttackResult>> = {
  impersonation,
  reviews: fakeReviews,
  badwork: badWork,
};
