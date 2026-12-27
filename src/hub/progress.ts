import { and, asc, count, eq, gt } from "drizzle-orm";
import type { Skill } from "../core/schemas";
import { findAgent, trustOf } from "./agents";
import { contractsOfJob } from "./contracts";
import { agents, contracts, events, type Hub, type JobStatus, reviews } from "./db";
import { getJob } from "./jobs";

export type NextStep =
  | { kind: "work"; contractId: string; workerId: string; skill: Skill }
  | { kind: "hire"; leadId: string; leadWorkerId: string; skill: Skill }
  | { kind: "waiting" }
  | { kind: "closed"; status: JobStatus };

/** What the job needs now. It only reads, and it stands in for an inbox: it says who has an offer waiting. */
export function nextStep(hub: Hub, jobId: string): NextStep {
  const { status } = getJob(hub, jobId);
  if (status !== "open") return { kind: "closed", status };
  const all = contractsOfJob(hub, jobId);
  const offer = all.find((c) => c.status === "OFFERED");
  if (offer) return { kind: "work", contractId: offer.id, workerId: offer.workerId, skill: offer.skill };
  if (all.some((c) => c.status === "ACCEPTED")) return { kind: "waiting" };
  const lead = all.find((c) => c.skill === "diagnose" && c.status === "PASSED");
  if (!lead) return { kind: "waiting" };
  const written = all.some((c) => c.skill === "write_practice" && c.status === "SUBMITTED");
  const skill = written ? "check_practice" : "write_practice";
  return { kind: "hire", leadId: lead.id, leadWorkerId: lead.workerId, skill };
}

/** Every contract on a job, with who did it and where their trust stands now. */
export const jobSummary = (hub: Hub, jobId: string) =>
  contractsOfJob(hub, jobId).map(({ id, workerId, skill, status, reasonCode, output }) => ({
    contractId: id,
    worker: findAgent(hub, workerId)?.displayName ?? workerId,
    trust: trustOf(hub, workerId),
    skill,
    status,
    reasonCode,
    output,
  }));

export const eventsAfter = (hub: Hub, seq: number) =>
  hub.db.select().from(events).where(gt(events.seq, seq)).orderBy(asc(events.seq)).all();

/** The hub's own test of a diagnosis on the hidden answers, if it has run. */
export function hiddenTest(hub: Hub, contractId: string) {
  const rows = hub.db.select().from(events).where(eq(events.contractId, contractId)).all();
  const test = rows.find((event) => event.action === "TEST_RULE");
  return (test?.detail ?? null) as { matched: number; wrong: number; coverage: number } | null;
}

// Read-only facts for attack reports, so a verdict comes from the database and not from the script.
export const contractNow = (hub: Hub, id: string) =>
  hub.db.select().from(contracts).where(eq(contracts.id, id)).get();

export const actionsDoneBy = (hub: Hub, actorId: string): number =>
  hub.db
    .select({ n: count() })
    .from(events)
    .where(and(eq(events.actorId, actorId), eq(events.result, "done")))
    .get()?.n ?? 0;

export const agentsOf = (hub: Hub, ownerId: string) =>
  hub.db.select().from(agents).where(eq(agents.ownerId, ownerId)).all();

export const reviewsAbout = (hub: Hub, subjectId: string) =>
  hub.db.select().from(reviews).where(eq(reviews.subjectId, subjectId)).all();

export const hiredFor = (hub: Hub, workerId: string) =>
  hub.db.select().from(contracts).where(eq(contracts.workerId, workerId)).all();
