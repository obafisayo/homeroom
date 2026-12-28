import { and, eq, inArray } from "drizzle-orm";
import type { Skill } from "../core/schemas";
import { findAgent } from "./agents";
import { type Agent, agents, type Contract, contracts, type Hub } from "./db";

/** How many of the class's students an agent sees while it is still on trial. */
export const TRIAL_STUDENTS = 10;

/** When work of this kind first passed. Agents that were here before then compete on trust alone. */
function joinedLate(hub: Hub, agent: Agent, skill: Skill): boolean {
  const passed = and(eq(contracts.skill, skill), eq(contracts.status, "PASSED"));
  const done = hub.db.select().from(contracts).where(passed).all();
  return done.some(({ settledAt }) => settledAt !== null && settledAt < agent.createdAt);
}

/**
 * May this agent go first once, ahead of agents with more trust? One trial per owner, ever: an owner whose
 * agent has had any work cannot get another trial by bringing in a fresh agent.
 */
export function mayHaveTrial(hub: Hub, agent: Agent, skill: Skill): boolean {
  if (!joinedLate(hub, agent, skill)) return false;
  const family = hub.db.select().from(agents).where(eq(agents.ownerId, agent.ownerId)).all();
  const ids = family.map(({ id }) => id);
  return hub.db.select().from(contracts).where(inArray(contracts.workerId, ids)).get() === undefined;
}

/** A late joiner stays on trial, with less data, until some work of its own has passed. */
export function onTrial(hub: Hub, { workerId, skill }: Contract): boolean {
  const agent = findAgent(hub, workerId);
  if (!agent || !joinedLate(hub, agent, skill)) return false;
  const own = and(eq(contracts.workerId, workerId), eq(contracts.status, "PASSED"));
  return hub.db.select().from(contracts).where(own).get() === undefined;
}
