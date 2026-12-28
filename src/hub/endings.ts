import { hireSecondChecker } from "./checking";
import { deadlineOf, HUB, moveContract, openContracts } from "./contracts";
import type { Contract, Hub, JobStatus } from "./db";
import { getJob, setJobStatus } from "./jobs";
import { logDone } from "./log";
import { punishNoDelivery } from "./settle";
import { hireNextForTask } from "./tasks";

export const STOPPED = "STOPPED_BY_HUMAN";

/** Works out what the job needs after a contract ended with no work. */
function afterNoWork(hub: Hub, contract: Contract, status: JobStatus): void {
  if (getJob(hub, contract.jobId).task) hireNextForTask(hub, contract.jobId);
  else if (contract.skill === "diagnose") setJobStatus(hub, contract.jobId, status);
  else if (contract.requesterId === HUB) hireSecondChecker(hub, contract.jobId);
  // Otherwise the Diagnoser hires the next agent itself.
}

/** Ends a contract without blame. */
export function cancelContract(hub: Hub, contract: Contract, reasonCode: string): void {
  moveContract(hub, contract, "CANCELLED", { reasonCode });
  afterNoWork(hub, contract, reasonCode === STOPPED ? "stopped" : "cancelled");
}

/** Closes offers and jobs that ran out of time. Only an accepted job costs trust. */
export function expireOverdue(hub: Hub): void {
  for (const contract of openContracts(hub)) {
    if (contract.status === "SUBMITTED" || hub.now() <= deadlineOf(contract)) continue;
    const accepted = contract.status === "ACCEPTED";
    const reasonCode = accepted ? "NEVER_DELIVERED" : "NOT_ANSWERED";
    moveContract(hub, contract, "EXPIRED", { reasonCode });
    if (accepted) punishNoDelivery(hub, contract);
    const reason = "No work arrived in time";
    logDone(hub, { actorId: HUB, action: "EXPIRE", reason, reasonCode, contractId: contract.id });
    afterNoWork(hub, contract, "failed");
  }
}
