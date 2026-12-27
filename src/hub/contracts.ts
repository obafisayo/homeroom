import { randomUUID } from "node:crypto";
import { and, count, eq, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import type { Skill } from "../core/schemas";
import { type Contract, type ContractStatus, contracts, type Hub } from "./db";
import { Refusal } from "./log";

/** Work must arrive within this time of the offer. */
export const CONTRACT_LIFE_MS = 5 * 60 * 1000;
export const TEACHER = "teacher";
export const HUB = "hub";

const NEXT: Record<ContractStatus, ContractStatus[]> = {
  OFFERED: ["ACCEPTED", "CANCELLED", "EXPIRED"],
  ACCEPTED: ["SUBMITTED", "CANCELLED", "EXPIRED"],
  SUBMITTED: ["PASSED", "FAILED", "CANCELLED"],
  PASSED: [],
  FAILED: [],
  CANCELLED: [],
  EXPIRED: [],
};
export const OPEN: ContractStatus[] = ["OFFERED", "ACCEPTED", "SUBMITTED"];

export const deadlineOf = (contract: Contract) => contract.createdAt + CONTRACT_LIFE_MS;

export function createContract(
  hub: Hub,
  values: {
    jobId: string;
    requesterId: string;
    workerId: string;
    skill: Skill;
  },
): Contract {
  return hub.db
    .insert(contracts)
    .values({
      id: randomUUID(),
      status: "OFFERED",
      createdAt: hub.now(),
      ...values,
    })
    .returning()
    .get();
}

/** The only way a contract changes state. */
export function moveContract(
  hub: Hub,
  contract: Contract,
  status: ContractStatus,
  changes: Partial<Pick<Contract, "input" | "output" | "reasonCode">> = {},
): Contract {
  if (!NEXT[contract.status].includes(status)) {
    throw new Refusal("BAD_STATE", `A contract cannot go from ${contract.status} to ${status}`);
  }
  const settledAt = NEXT[status].length === 0 ? hub.now() : null;
  return hub.db
    .update(contracts)
    .set({ ...changes, status, settledAt })
    .where(eq(contracts.id, contract.id))
    .returning()
    .get();
}

export const contractsOfJob = (hub: Hub, jobId: string): Contract[] =>
  hub.db.select().from(contracts).where(eq(contracts.jobId, jobId)).orderBy(sql`rowid`).all();

export const openContracts = (hub: Hub): Contract[] =>
  hub.db.select().from(contracts).where(inArray(contracts.status, OPEN)).orderBy(sql`rowid`).all();

/**
 * 1 for a job's first contract, 2 for its second. The same on every run, unlike the ID.
 * Work a person stopped is not counted, so whoever takes over is asked what the first agent was asked.
 */
export function contractNumber(hub: Hub, contract: Contract): number {
  const mine = hub.db
    .select({ row: sql<number>`rowid` })
    .from(contracts)
    .where(eq(contracts.id, contract.id));
  const upToMine = and(
    eq(contracts.jobId, contract.jobId),
    lte(sql`rowid`, sql`(${mine})`),
    or(isNull(contracts.reasonCode), ne(contracts.reasonCode, "STOPPED_BY_HUMAN")),
  );
  return hub.db.select({ n: count() }).from(contracts).where(upToMine).get()?.n ?? 0;
}

/** Finds a contract, but only for the worker named on it. */
export function contractForWorker(hub: Hub, contractId: string, agentId: string): Contract {
  const contract = hub.db.select().from(contracts).where(eq(contracts.id, contractId)).get();
  if (!contract || contract.workerId !== agentId) {
    throw new Refusal("NO_CONTRACT", "This agent is not the worker on that contract");
  }
  return contract;
}
