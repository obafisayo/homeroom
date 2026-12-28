import { eq } from "drizzle-orm";
import type { Envelope } from "../core/envelope";
import { findAgent, register } from "./agents";
import { getData, permitFor } from "./broker";
import { disputedQuestions, waitingChecker } from "./checking";
import { contractForWorker, contractsOfJob, createContract, deadlineOf, moveContract } from "./contracts";
import { type Contract, contracts, type Hub } from "./db";
import { type Discovery, discover } from "./discovery";
import { cancelContract } from "./endings";
import { getJob } from "./jobs";
import { settleSubmission } from "./judge";
import { Refusal } from "./log";
import { addReview } from "./reviews";
import { sayToTeacher } from "./talk";
import { buildWork, pendingPractice } from "./work";

/** `why` goes in the log. `data` goes back to the agent. */
export type ActionResult = { data: unknown; why: string; detail?: unknown };
type Hiring = Extract<Envelope, { type: "DISCOVER" | "OFFER" }>;

/** Checks that the sender leads this job and that the job needs this skill now. */
function searchFor(
  hub: Hub,
  { keyId, body: { contractId, skill } }: Hiring,
): { lead: Contract; found: Discovery } {
  const lead = contractForWorker(hub, contractId, keyId);
  if (lead.skill !== "diagnose") throw new Refusal("NOT_PERMITTED", "Only the agent leading a job may hire");
  if (lead.status !== "PASSED") throw new Refusal("BAD_STATE", "The diagnosis must pass first");
  if (getJob(hub, lead.jobId).status !== "open") throw new Refusal("BAD_STATE", "This job is closed");

  const writer = pendingPractice(hub, lead.jobId);
  const busy = contractsOfJob(hub, lead.jobId).some(
    (c) => c.skill === skill && ["OFFERED", "ACCEPTED", "SUBMITTED"].includes(c.status),
  );
  if (busy) throw new Refusal("BAD_STATE", "Someone is already doing that work");
  if (skill === "check_practice" && !writer)
    throw new Refusal("BAD_STATE", "There is no practice to check yet");

  const together = skill === "check_practice" ? [keyId, writer?.workerId ?? ""] : [keyId];
  const excludeOwners = together.flatMap((id) => findAgent(hub, id)?.ownerId ?? []);
  return {
    lead,
    found: discover(hub, { skill, jobId: lead.jobId, excludeOwners }),
  };
}

function offer(hub: Hub, message: Extract<Envelope, { type: "OFFER" }>): ActionResult {
  const { skill, workerId } = message.body;
  const { lead, found } = searchFor(hub, message);
  const chosen = found.ranked.find((candidate) => candidate.agentId === workerId);
  if (!chosen) {
    const reasonCode = found.excluded.find((agent) => agent.agentId === workerId)?.reasonCode ?? "NO_AGENT";
    throw new Refusal(reasonCode, "That agent cannot be hired for this work");
  }
  const contract = createContract(hub, {
    jobId: lead.jobId,
    requesterId: message.keyId,
    workerId,
    skill,
  });
  return {
    data: { contractId: contract.id, deadline: deadlineOf(contract) },
    why: `Hired ${chosen.displayName}, ranked ${chosen.rank} of ${found.ranked.length}`,
    detail: { newContractId: contract.id, rank: chosen.rank, ...found },
  };
}

function accept(hub: Hub, contract: Contract): ActionResult {
  // Checked before building the work, which may no longer exist.
  if (contract.status !== "OFFERED") throw new Refusal("BAD_STATE", `This contract is ${contract.status}`);
  const first = waitingChecker(hub, contract.jobId);
  const input = buildWork(hub, contract, first ? disputedQuestions(first) : []);
  const accepted = moveContract(hub, contract, "ACCEPTED", { input });
  // Send only the work. input.key says which story is the control.
  return {
    data: {
      contractId: contract.id,
      skill: contract.skill,
      deadline: deadlineOf(contract),
      work: input.work,
      ...(contract.skill === "diagnose" ? { permit: permitFor(hub, accepted) } : {}),
    },
    why: `Accepted ${contract.skill}`,
  };
}

function submit(hub: Hub, contract: Contract, output: unknown): ActionResult {
  if (contract.status !== "ACCEPTED") throw new Refusal("BAD_STATE", `This contract is ${contract.status}`);
  settleSubmission(hub, contract, output);
  const after = hub.db.select().from(contracts).where(eq(contracts.id, contract.id)).get();
  return {
    data: { status: after?.status, reasonCode: after?.reasonCode },
    why: `Handed in ${contract.skill}`,
  };
}

function decline(
  hub: Hub,
  contract: Contract,
  reasonCode: "CANNOT_MEET_CHECKS" | "NO_RULE_FOUND",
): ActionResult {
  if (contract.status !== "OFFERED" && contract.status !== "ACCEPTED") {
    throw new Refusal("BAD_STATE", "Work that was handed in cannot be declined");
  }
  if (reasonCode === "NO_RULE_FOUND" && contract.skill !== "diagnose")
    throw new Refusal("BAD_SHAPE", "Only a Diagnoser looks for rules");
  cancelContract(hub, contract, reasonCode);
  return {
    data: { status: "CANCELLED", reasonCode },
    why: `Declined: ${reasonCode}`,
  };
}

/** Runs one checked message. Throws Refusal to say no. */
export function runAction(hub: Hub, message: Envelope): ActionResult {
  const mine = (contractId: string) => contractForWorker(hub, contractId, message.keyId);
  switch (message.type) {
    case "REGISTER":
      return {
        data: register(hub, message),
        why: `${message.body.displayName} joined with an owner's invite`,
      };
    case "DISCOVER": {
      const { found } = searchFor(hub, message);
      return {
        data: found,
        why: `Looked for ${message.body.skill}`,
        detail: found,
      };
    }
    case "OFFER":
      return offer(hub, message);
    case "ACCEPT":
      return accept(hub, mine(message.body.contractId));
    case "GET_DATA": {
      const data = getData(hub, mine(message.body.contractId), message.body.permit);
      return {
        data,
        why: `Allowed to see: ${data.tier}`,
        detail: { tier: data.tier },
      };
    }
    case "SUBMIT":
      return submit(hub, mine(message.body.contractId), message.body.output);
    case "DECLINE":
      return decline(hub, mine(message.body.contractId), message.body.reasonCode);
    case "REVIEW":
      return {
        data: addReview(hub, message.keyId, message.body),
        why: "Left a review",
      };
    case "SAY":
      return { data: sayToTeacher(hub, message.keyId, message.body), why: "Answered the teacher" };
  }
}
