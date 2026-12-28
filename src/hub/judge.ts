import { hiddenQuestions, visibleQuestions } from "../core/classroom";
import { judgeDiagnosis } from "../core/evidence";
import { checkPractice } from "../core/items";
import { type Diagnosis, diagnosisSchema, practiceSchema, readingsSchema } from "../core/schemas";
import { settleFirstChecker, settleSecondChecker } from "./checking";
import { HUB, moveContract } from "./contracts";
import type { Contract, Hub } from "./db";
import { getJob, loadClass, setJobStatus } from "./jobs";
import { logDone, Refusal } from "./log";
import { fail, pass } from "./settle";
import { settleTask, TASK_FORMATS } from "./tasks";
import { passedDiagnosis, practiceOf } from "./work";

const FORMATS = {
  diagnose: diagnosisSchema,
  write_practice: practiceSchema,
  check_practice: readingsSchema,
  ...TASK_FORMATS,
};

/** Takes one submission, saves it and judges it. */
export function settleSubmission(hub: Hub, contract: Contract, output: unknown): void {
  const parsed = FORMATS[contract.skill].safeParse(output);
  if (!parsed.success) throw new Refusal("BAD_SHAPE", "The work is not in the agreed format");
  const submitted = moveContract(hub, contract, "SUBMITTED", { output: parsed.data });
  if (getJob(hub, contract.jobId).task) settleTask(hub, submitted);
  else if (contract.skill === "diagnose") settleDiagnosis(hub, submitted);
  else if (contract.skill === "write_practice") settlePractice(hub, submitted);
  else if (contract.requesterId === HUB) settleSecondChecker(hub, submitted);
  else settleFirstChecker(hub, submitted);
}

function settleDiagnosis(hub: Hub, contract: Contract): void {
  const { questions, rows } = loadClass(hub, getJob(hub, contract.jobId));
  const result = judgeDiagnosis((contract.output as Diagnosis).rule, hiddenQuestions(questions), rows);
  const reason = "Ran the rule on answers the agent never saw";
  logDone(hub, { actorId: HUB, action: "TEST_RULE", reason, contractId: contract.id, detail: result });

  if (result.verdict === "PASSED") {
    pass(hub, contract);
  } else if (result.verdict === "FAILED") {
    fail(hub, contract, "LOW_COVERAGE");
    setJobStatus(hub, contract.jobId, "failed");
  } else {
    moveContract(hub, contract, "CANCELLED", { reasonCode: "NOT_ENOUGH_EVIDENCE" });
    setJobStatus(hub, contract.jobId, "cancelled");
  }
}

/** Code checks first. If they pass, the work stays SUBMITTED until a Checker has read it. */
function settlePractice(hub: Hub, contract: Contract): void {
  const job = getJob(hub, contract.jobId);
  const { op, questions } = loadClass(hub, job);
  const { rule } = passedDiagnosis(hub, job.id);
  const problems = checkPractice(practiceOf(contract), rule, op, visibleQuestions(questions));
  const reason = `${problems.length} problems found`;
  logDone(hub, { actorId: HUB, action: "CHECK_MATHS", reason, contractId: contract.id, detail: problems });
  if (problems.length > 0) fail(hub, contract, problems[0].code);
}
