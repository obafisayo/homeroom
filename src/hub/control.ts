import { eq } from "drizzle-orm";
import { findAgent } from "./agents";
import { contractsOfJob, moveContract, OPEN, openContracts, TEACHER } from "./contracts";
import { type Agent, type AgentStatus, agents, type Hub, jobs } from "./db";
import { cancelContract, STOPPED } from "./endings";
import { getJob, setJobStatus } from "./jobs";
import { logDone, Refusal, type Reply, refuse } from "./log";
import { humanReset } from "./settle";

/** Runs one human action. It needs a reason, and it is saved completely or not at all. */
function act(hub: Hub, action: string, reason: string, detail: object, run: () => unknown): Reply {
  const entry = { actorId: TEACHER, action, reason, detail };
  try {
    return hub.db.transaction(() => {
      if (reason.trim() === "") throw new Refusal("NO_REASON", "Please give a reason");
      const data = run();
      logDone(hub, { ...entry, detail: { ...detail, ...(data as object) } });
      return { ok: true, data };
    });
  } catch (error) {
    if (error instanceof Refusal)
      return refuse(hub, {
        ...entry,
        reasonCode: error.reasonCode,
        reason: error.message,
      });
    throw error;
  }
}

function mustFind(hub: Hub, agentId: string): Agent {
  const agent = findAgent(hub, agentId);
  if (!agent) throw new Refusal("NO_AGENT", "There is no such agent");
  return agent;
}

const setStatus = (hub: Hub, agentId: string, status: AgentStatus) =>
  hub.db.update(agents).set({ status }).where(eq(agents.id, agentId)).run();

function stopJob(hub: Hub, jobId: string): void {
  for (const contract of contractsOfJob(hub, jobId)) {
    if (OPEN.includes(contract.status)) moveContract(hub, contract, "CANCELLED", { reasonCode: STOPPED });
  }
  setJobStatus(hub, jobId, "stopped");
}

const openJobs = (hub: Hub) => hub.db.select().from(jobs).where(eq(jobs.status, "open")).all();

export const stopAll = (hub: Hub, reason: string): Reply =>
  act(hub, "STOP_ALL", reason, {}, () => {
    for (const job of openJobs(hub)) stopJob(hub, job.id);
  });

/** Turns the network back on. Agents that were paused or quarantined stay that way. */
export const resumeAll = (hub: Hub, reason: string): Reply =>
  act(hub, "RESUME_ALL", reason, {}, () => undefined);

/** Lets a person say more after stopping. It changes nothing except the log. */
export const addNote = (hub: Hub, note: string): Reply => act(hub, "STOP_NOTE", note, {}, () => undefined);

export const pause = (hub: Hub, agentId: string, reason: string): Reply =>
  act(hub, "PAUSE", reason, { agentId }, () => {
    if (mustFind(hub, agentId).status !== "active")
      throw new Refusal("BAD_STATE", "Only an active agent can be paused");
    setStatus(hub, agentId, "paused");
    // Jobs this agent leads cannot go on without it.
    for (const job of openJobs(hub)) {
      const lead = contractsOfJob(hub, job.id).find((c) => c.skill === "diagnose");
      if (lead?.workerId === agentId) stopJob(hub, job.id);
    }
    // Unfinished work goes to someone else. Work already handed in is still judged.
    for (const contract of openContracts(hub)) {
      if (contract.workerId === agentId && contract.status !== "SUBMITTED")
        cancelContract(hub, contract, STOPPED);
    }
  });

/** Only undoes a pause. A quarantine needs resetTrust, which is a separate decision. */
export const resume = (hub: Hub, agentId: string, reason: string): Reply =>
  act(hub, "RESUME", reason, { agentId }, () => {
    if (mustFind(hub, agentId).status !== "paused")
      throw new Refusal("BAD_STATE", "Only a paused agent can be resumed");
    setStatus(hub, agentId, "active");
  });

export const resetTrust = (hub: Hub, agentId: string, reason: string): Reply =>
  act(hub, "RESET_TRUST", reason, { agentId }, () => {
    mustFind(hub, agentId);
    return { points: humanReset(hub, agentId) };
  });

export const approve = (hub: Hub, jobId: string, reason: string): Reply =>
  act(hub, "APPROVE", reason, { jobId }, () => {
    const { status } = getJob(hub, jobId);
    if (status !== "ready" && status !== "needs_human")
      throw new Refusal("BAD_STATE", "This job has nothing to approve");
    setJobStatus(hub, jobId, "approved");
  });
