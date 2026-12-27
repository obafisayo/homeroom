import { agrees, type Reading, secondOpinion } from "../core/readings";
import type { Readings } from "../core/schemas";
import { findAgent } from "./agents";
import { contractsOfJob, createContract, HUB, moveContract } from "./contracts";
import type { Contract, Hub } from "./db";
import { discover } from "./discovery";
import { setJobStatus } from "./jobs";
import { logDone } from "./log";
import { fail, pass, passWithoutPoints } from "./settle";
import { type ContractInput, pendingPractice, type StoryKey } from "./work";

/** Puts each story next to the sum it should describe and the sum the Checker read. */
function compare(contract: Contract) {
  const key = (contract.input as ContractInput).key as StoryKey;
  const { readings } = contract.output as { readings: Readings };
  const { stories } = (contract.input as ContractInput).work as {
    stories: { storyId: string; story: string }[];
  };
  return Object.entries(key).map(([storyId, { questionId, sum }]) => {
    // A story the Checker skipped counts as "unclear".
    const reading: Reading = readings.find((r) => r.storyId === storyId)?.sum ?? null;
    const story = stories.find((s) => s.storyId === storyId)?.story ?? "";
    return { questionId, story, sum, reading, agreed: agrees(reading, sum) };
  });
}

/** For the teacher's side only: each story a Checker read differently from what was written. */
export const disagreements = (hub: Hub, jobId: string) =>
  contractsOfJob(hub, jobId)
    .filter((c) => c.skill === "check_practice" && c.output !== null)
    .flatMap((contract) =>
      compare(contract)
        .filter((result) => !result.agreed)
        .map((result) => ({ checker: findAgent(hub, contract.workerId)?.displayName ?? "", ...result })),
    );

/** The first Checker, while its dispute with the Writer is still open. */
export const waitingChecker = (hub: Hub, jobId: string): Contract | undefined =>
  contractsOfJob(hub, jobId).find(
    (c) => c.skill === "check_practice" && c.status === "SUBMITTED" && c.requesterId !== HUB,
  );

/** Questions where the first Checker and the Writer disagree. */
export const disputedQuestions = (first: Contract): string[] =>
  compare(first).flatMap(({ questionId, agreed }) => (questionId === null || agreed ? [] : [questionId]));

export function settleFirstChecker(hub: Hub, contract: Contract): void {
  const control = compare(contract).find(({ questionId }) => questionId === null);
  if (!control?.agreed) {
    fail(hub, contract, "MISREAD_CONTROL"); // The Writer's work now waits for another Checker.
  } else if (disputedQuestions(contract).length > 0) {
    hireSecondChecker(hub, contract.jobId);
  } else {
    pass(hub, contract);
    acceptPractice(hub, contract.jobId);
  }
}

function acceptPractice(hub: Hub, jobId: string): void {
  const writer = pendingPractice(hub, jobId);
  if (!writer) throw new Error("The Writer's contract is missing");
  pass(hub, writer);
  setJobStatus(hub, jobId, "ready");
}

/** The hub hires here, not the Diagnoser, because the Diagnoser wants its job to finish. */
export function hireSecondChecker(hub: Hub, jobId: string): void {
  const involved = contractsOfJob(hub, jobId).filter(
    (c) => c.status === "PASSED" || c.status === "SUBMITTED",
  );
  const excludeOwners = involved.flatMap((c) => findAgent(hub, c.workerId)?.ownerId ?? []);
  const found = discover(hub, { skill: "check_practice", jobId, excludeOwners });
  const [best] = found.ranked;
  if (!best) {
    askTeacher(hub, jobId, "No independent second Checker is available");
    return;
  }
  const values = { jobId, requesterId: HUB, workerId: best.agentId, skill: "check_practice" as const };
  const contract = createContract(hub, values);
  const reason = `${best.displayName} ranked first for a second opinion`;
  logDone(hub, { actorId: HUB, action: "OFFER", reason, contractId: contract.id, detail: found });
}

export function settleSecondChecker(hub: Hub, second: Contract): void {
  const first = waitingChecker(hub, second.jobId);
  const writer = pendingPractice(hub, second.jobId);
  if (!first || !writer) throw new Error("The contracts behind this dispute are missing");
  const firstReadings = new Map(compare(first).map((r) => [r.questionId, r.reading]));
  const opinions = compare(second).map(({ questionId, sum, reading }) =>
    secondOpinion(sum, firstReadings.get(questionId) ?? null, reading),
  );
  passWithoutPoints(hub, second, "SECOND_OPINION");

  const mismatch = opinions.includes("STORY_MISMATCH");
  if (!mismatch && opinions.includes("NEEDS_HUMAN")) {
    askTeacher(hub, second.jobId, "All three readings of a story differ");
    return;
  }
  const misreads = opinions.filter((opinion) => opinion === "WRITER_RIGHT").length;
  if (misreads >= 2) fail(hub, first, "CHECKER_UNRELIABLE");
  else if (misreads === 1) passWithoutPoints(hub, first, "ONE_MISREAD");
  else pass(hub, first);

  if (mismatch) fail(hub, writer, "STORY_MISMATCH");
  else acceptPractice(hub, second.jobId);
}

/** A person must decide. Nobody gains or loses trust. */
function askTeacher(hub: Hub, jobId: string, reason: string): void {
  const first = waitingChecker(hub, jobId);
  const writer = pendingPractice(hub, jobId);
  const disputed = first ? disputedQuestions(first) : [];
  for (const contract of [first, writer]) {
    if (contract) moveContract(hub, contract, "CANCELLED", { reasonCode: "NEEDS_HUMAN" });
  }
  setJobStatus(hub, jobId, "needs_human");
  const contractId = writer?.id;
  logDone(hub, {
    actorId: HUB,
    action: "ASK_TEACHER",
    reason,
    reasonCode: "NEEDS_HUMAN",
    contractId,
    detail: { disputed },
  });
}
