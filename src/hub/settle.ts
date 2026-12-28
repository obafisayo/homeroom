// The only file that writes trust events. Nothing here looks at AI output: callers pass a verdict.
import { and, eq, gt, sum } from "drizzle-orm";
import { HIRE_LINE, POINTS, pointsForPass, pointsForReset, QUARANTINE_LINE } from "../core/trust";
import { findAgent, trustOf, trustSum } from "./agents";
import { HUB, moveContract } from "./contracts";
import { agents, type Contract, type Hub, trustEvents } from "./db";
import { getJob, shapedByTeacher } from "./jobs";
import { logDone, Refusal } from "./log";

type TrustChange = {
  agentId: string;
  points: number;
  reasonCode: string;
  contractId?: string;
  counterpartOwnerId?: string;
};

function changeTrust(hub: Hub, change: TrustChange): void {
  hub.db
    .insert(trustEvents)
    .values({ ...change, createdAt: hub.now() })
    .run();
  if (trustOf(hub, change.agentId) < QUARANTINE_LINE) quarantine(hub, change.agentId, change.reasonCode);
}

function quarantine(hub: Hub, agentId: string, reasonCode: string): void {
  if (findAgent(hub, agentId)?.status === "quarantined") return;
  hub.db.update(agents).set({ status: "quarantined" }).where(eq(agents.id, agentId)).run();
  const reason = "Trust fell too low or identity was faked";
  logDone(hub, { actorId: HUB, action: "QUARANTINE", reason, reasonCode, detail: { agentId } });
}

/** Called only when a valid signature proves who sent the false claim. */
export function punishImpersonation(hub: Hub, agentId: string): void {
  changeTrust(hub, { agentId, points: POINTS.impersonation, reasonCode: "IDENTITY_MISMATCH" });
  quarantine(hub, agentId, "IDENTITY_MISMATCH"); // Even if trust was high enough to survive.
}

/** An agent accepted a job and went quiet. */
export function punishNoDelivery(hub: Hub, { workerId: agentId, id: contractId }: Contract): void {
  changeTrust(hub, { agentId, points: POINTS.neverDelivered, reasonCode: "NEVER_DELIVERED", contractId });
}

/** A person gives an agent another chance. The only way out of quarantine. Returns the points added. */
export function humanReset(hub: Hub, agentId: string): number {
  const isLow = trustOf(hub, agentId) < HIRE_LINE;
  if (!isLow && findAgent(hub, agentId)?.status !== "quarantined") {
    throw new Refusal("RESET_NOT_NEEDED", `Reset is only for agents below ${HIRE_LINE} or in quarantine`);
  }
  // An impersonator with high trust keeps what is left, but gains nothing.
  const points = isLow ? pointsForReset(trustSum(hub, agentId)) : 0;
  changeTrust(hub, { agentId, points, reasonCode: "HUMAN_RESET" });
  hub.db.update(agents).set({ status: "active" }).where(eq(agents.id, agentId)).run();
  return points;
}

/** What this agent has already earned from one owner. Resets have no owner, so they never count. */
function earnedFrom(hub: Hub, agentId: string, ownerId: string): number {
  const gains = and(
    eq(trustEvents.agentId, agentId),
    eq(trustEvents.counterpartOwnerId, ownerId),
    gt(trustEvents.points, 0),
  );
  const row = hub.db
    .select({ n: sum(trustEvents.points) })
    .from(trustEvents)
    .where(gains)
    .get();
  return Number(row?.n ?? 0);
}

const NO_TRUST = {
  edited: ", the teacher edited this class",
  mistake: ", the teacher chose this class's mistake",
  photo: ", the photo was the teacher's own",
};

function close(
  hub: Hub,
  contract: Contract,
  status: "PASSED" | "FAILED",
  reasonCode: string,
  earned: number,
) {
  // A teacher who changed the answers or chose the mistake could otherwise use them to score an agent.
  const shaped = shapedByTeacher(getJob(hub, contract.jobId));
  const points = shaped ? 0 : earned;
  moveContract(hub, contract, status, { reasonCode });
  const { id: contractId, workerId: agentId, skill } = contract;
  changeTrust(hub, {
    agentId,
    points,
    reasonCode,
    contractId,
    counterpartOwnerId: counterpart(hub, contract),
  });
  logDone(hub, {
    actorId: HUB,
    action: `WORK_${status}`,
    reason: `${skill}: ${points} points${shaped ? NO_TRUST[shaped] : ""}`,
    reasonCode,
    contractId,
  });
}

/** The teacher and the hub count as one owner each, so the cap applies to them too. */
const counterpart = (hub: Hub, { requesterId }: Contract) =>
  findAgent(hub, requesterId)?.ownerId ?? requesterId;

export function pass(hub: Hub, contract: Contract): void {
  const points = pointsForPass(earnedFrom(hub, contract.workerId, counterpart(hub, contract)));
  close(hub, contract, "PASSED", "WORK_PASSED", points);
}

/** Closes work as PASSED for 0 points. */
export function passWithoutPoints(hub: Hub, contract: Contract, reasonCode: string): void {
  close(hub, contract, "PASSED", reasonCode, 0);
}

export function fail(hub: Hub, contract: Contract, reasonCode: string): void {
  close(hub, contract, "FAILED", reasonCode, POINTS.failed);
}
