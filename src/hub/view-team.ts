import { and, asc, eq, lt, sum } from "drizzle-orm";
import { OWNER_CAP, trustFromSum } from "../core/trust";
import { findAgent, trustOf } from "./agents";
import { contractsOfJob, HUB, TEACHER } from "./contracts";
import { type Contract, events, type Hub, owners, trustEvents } from "./db";
import type { Discovery } from "./discovery";
import { getJob, shapedByTeacher } from "./jobs";

export const nameOf = (hub: Hub, id: string): string =>
  id === TEACHER
    ? "the teacher"
    : id === HUB
      ? "the hub"
      : (findAgent(hub, id)?.displayName ?? "an unknown sender");

const ownerName = (hub: Hub, ownerId = "") =>
  hub.db.select().from(owners).where(eq(owners.id, ownerId)).get()?.name ?? "";

/** The ranking saved in the log at the moment this agent was hired. */
function hiringOf(contract: Contract, all: (typeof events.$inferSelect)[]): Discovery | null {
  const entry = all.find(({ action, contractId, detail }) => {
    if (action === "POST_JOB") return contractId === contract.id;
    if (action !== "OFFER") return false;
    // The Diagnoser's offer is logged on its own contract, and the hub's on the new one.
    const made = (detail as { newContractId?: string } | null)?.newContractId ?? contractId;
    return made === contract.id;
  });
  return (entry?.detail as Discovery | undefined) ?? null;
}

/** One line on why this agent was picked. It compares the real ranking, in the order discovery sorts. */
export function whyChosen({ ranked, excluded }: Discovery, workerId: string): string {
  const mine = ranked.find((c) => c.agentId === workerId);
  if (!mine) return "";
  if (mine.rank !== 1) return `ranked ${mine.rank} of ${ranked.length}`;
  if (mine.trial) return "a newcomer's one trial job";
  const next = ranked[1];
  if (!next)
    return excluded.every((c) => c.reasonCode === "NO_SKILL")
      ? "the only agent with this skill"
      : "the only agent who could take it";
  if (mine.trust > next.trust) return "highest trust";
  return mine.completedJobs < next.completedJobs
    ? "joint highest trust, fewer jobs so far"
    : "joint highest trust, joined first";
}

/** Trust just before and after this contract was settled, or null while it is open. */
function trustChange(hub: Hub, contract: Contract) {
  const event = hub.db.select().from(trustEvents).where(eq(trustEvents.contractId, contract.id)).get();
  if (!event) return null;
  const earlier = and(eq(trustEvents.agentId, contract.workerId), lt(trustEvents.id, event.id));
  const before = Number(
    hub.db
      .select({ n: sum(trustEvents.points) })
      .from(trustEvents)
      .where(earlier)
      .get()?.n ?? 0,
  );
  const job = getJob(hub, contract.jobId);
  const shaped = shapedByTeacher(job);
  const giver = findAgent(hub, contract.requesterId);
  const from = giver
    ? ownerName(hub, giver.ownerId)
    : contract.requesterId === HUB
      ? "the hub"
      : job.teacherName;
  const why =
    shaped !== null
      ? shaped === "edited"
        ? "you edited this class"
        : "you chose this mistake"
      : event.reasonCode === "WORK_PASSED"
        ? `cap reached, ${from} already gave +${OWNER_CAP}`
        : null;
  return {
    before: trustFromSum(before),
    after: trustFromSum(before + event.points),
    /** Why trust did not move. Whoever gives the work can add only so much trust in all. */
    capped: event.points === 0 ? why : null,
  };
}

/** Everyone hired for a job, in order, with who hired them, why, and what it did to their trust. */
export function teamOf(hub: Hub, jobId: string) {
  const log = hub.db.select().from(events).orderBy(asc(events.seq)).all();
  return contractsOfJob(hub, jobId).map((contract) => {
    const agent = findAgent(hub, contract.workerId);
    const hiring = hiringOf(contract, log);
    return {
      contractId: contract.id,
      name: agent?.displayName ?? "",
      owner: ownerName(hub, agent?.ownerId),
      skill: contract.skill,
      status: contract.status,
      reasonCode: contract.reasonCode,
      // A teacher posts the job, but discovery picks the agent.
      hiredBy: [TEACHER, HUB].includes(contract.requesterId) ? null : nameOf(hub, contract.requesterId),
      why: hiring ? whyChosen(hiring, contract.workerId) : "",
      ranked: hiring?.ranked.map(({ agentId: _, ...rest }) => rest) ?? [],
      excluded: hiring?.excluded.map(({ displayName, reasonCode }) => ({ displayName, reasonCode })) ?? [],
      trustNow: trustOf(hub, contract.workerId),
      trust: trustChange(hub, contract),
    };
  });
}
