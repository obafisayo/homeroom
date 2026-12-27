import { and, eq } from "drizzle-orm";
import type { Envelope } from "../core/envelope";
import { contracts, type Hub, reviews } from "./db";
import { Refusal } from "./log";

/** Saves a review from someone who was on the contract. Reviews never change trust. */
export function addReview(hub: Hub, reviewerId: string, body: Extract<Envelope, { type: "REVIEW" }>["body"]) {
  const { contractId, subjectId, stars, text } = body;
  const contract = hub.db.select().from(contracts).where(eq(contracts.id, contractId)).get();
  const pair = [contract?.requesterId, contract?.workerId];
  if (reviewerId === subjectId || !pair.includes(reviewerId) || !pair.includes(subjectId)) {
    throw new Refusal("NO_CONTRACT", "Reviewer and subject did not work together on that contract");
  }
  if (contract?.status !== "PASSED" && contract?.status !== "FAILED") {
    throw new Refusal("BAD_STATE", "Only settled work can be reviewed");
  }
  const mine = and(eq(reviews.contractId, contractId), eq(reviews.reviewerId, reviewerId));
  if (hub.db.select().from(reviews).where(mine).get())
    throw new Refusal("ALREADY_REVIEWED", "One review per contract");
  hub.db.insert(reviews).values({ contractId, reviewerId, subjectId, stars, text, counted: true }).run();
  return { saved: true, trustPoints: 0 };
}
