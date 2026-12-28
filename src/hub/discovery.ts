import { asc, eq } from "drizzle-orm";
import type { Skill } from "../core/schemas";
import { HIRE_LINE } from "../core/trust";
import { completedJobs, trustOf } from "./agents";
import { contractsOfJob } from "./contracts";
import { type Agent, agents, type Hub, jobs, owners } from "./db";

export type Candidate = {
  rank: number;
  agentId: string;
  displayName: string;
  ownerName: string;
  trust: number;
  completedJobs: number;
  /** The teacher asked for this agent by name. */
  requested?: true;
};
export type Excluded = {
  agentId: string;
  displayName: string;
  reasonCode: string;
};
export type Discovery = { ranked: Candidate[]; excluded: Excluded[] };

type Search = { skill: Skill; jobId: string; excludeOwners: string[] };

/** Ranks agents for a job. Everyone left out is listed with the reason. */
export function discover(hub: Hub, { skill, jobId, excludeOwners }: Search): Discovery {
  const ownerNames = new Map(
    hub.db
      .select()
      .from(owners)
      .all()
      .map((owner) => [owner.id, owner.name]),
  );
  // An agent that failed, declined or timed out on this job is not asked again.
  const alreadyTried = new Set(
    contractsOfJob(hub, jobId)
      .filter((c) => c.skill === skill && ["FAILED", "CANCELLED", "EXPIRED"].includes(c.status))
      .map((c) => c.workerId),
  );

  const requested = hub.db.select().from(jobs).where(eq(jobs.id, jobId)).get()?.requested ?? [];
  const whyNot = (agent: Agent, trust: number): string | null => {
    if (!agent.skills.includes(skill)) return "NO_SKILL";
    if (agent.status === "paused") return "AGENT_PAUSED";
    if (agent.status === "quarantined") return "AGENT_QUARANTINED";
    if (!agent.permissions.includes("submit_work")) return "NOT_PERMITTED";
    if (trust < HIRE_LINE) return "LOW_TRUST";
    if (excludeOwners.includes(agent.ownerId)) return "SAME_OWNER";
    return alreadyTried.has(agent.id) ? "ALREADY_TRIED" : null;
  };

  const ranked: Omit<Candidate, "rank">[] = [];
  const excluded: Excluded[] = [];
  // Read in joining order. The sort below keeps that order for ties.
  for (const agent of hub.db.select().from(agents).orderBy(asc(agents.joinOrder)).all()) {
    const trust = trustOf(hub, agent.id);
    const reasonCode = whyNot(agent, trust);
    const { id: agentId, displayName } = agent;
    if (reasonCode) excluded.push({ agentId, displayName, reasonCode });
    else {
      const ownerName = ownerNames.get(agent.ownerId) ?? "";
      ranked.push({
        agentId,
        displayName,
        ownerName,
        trust,
        completedJobs: completedJobs(hub, agentId),
        ...(requested.includes(agentId) ? { requested: true as const } : {}),
      });
    }
  }
  // The teacher's choice comes first, but only among agents that passed every rule above.
  const asked = (agent: { requested?: true }) => Number(agent.requested ?? false);
  ranked.sort((x, y) => asked(y) - asked(x) || y.trust - x.trust || x.completedJobs - y.completedJobs);
  return {
    ranked: ranked.map((candidate, i) => ({ rank: i + 1, ...candidate })),
    excluded,
  };
}
