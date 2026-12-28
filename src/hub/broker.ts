import { createHash } from "node:crypto";
import { type Answers, visibleQuestions } from "../core/classroom";
import { sameValue } from "../core/fraction";
import { issuePermit, lowerTier, PERMIT, type Permit, readPermit } from "../core/permit";
import { type Question, rightAnswer, shuffle } from "../core/questions";
import { dataTier } from "../core/trust";
import { trustOf } from "./agents";
import { deadlineOf } from "./contracts";
import { type Contract, dataAccess, type Hub } from "./db";
import { getJob, loadClass } from "./jobs";
import { Refusal } from "./log";
import { onTrial, TRIAL_STUDENTS } from "./trial";
import { randomFor } from "./work";

const totals = (questions: Question[], rows: Answers[]) =>
  questions.map((q) => {
    const right = rows.filter((row) => sameValue(row[q.id], rightAnswer(q))).length;
    return { questionId: q.id, right, wrong: rows.length - right };
  });

/** Copies only the visible answers. The label comes from this contract's own shuffle. */
const maskedRows = (questions: Question[], rows: Answers[]) =>
  rows.map((row, index) => ({
    label: `Student ${String(index + 1).padStart(2, "0")}`,
    answers: Object.fromEntries(questions.map((q) => [q.id, row[q.id]])),
  }));

/** Worked out from the network's own key, so it is never saved anywhere. */
const permitSecret = (hub: Hub) =>
  createHash("sha256")
    .update("data permits")
    .update(hub.key.export({ format: "der", type: "pkcs8" }))
    .digest();

/** Given out with the work. Only for this agent, this contract and until its deadline. */
export const permitFor = (hub: Hub, contract: Contract): Permit =>
  issuePermit(permitSecret(hub), contract.id, [
    PERMIT.agent(contract.workerId),
    PERMIT.contract(contract.id),
    PERMIT.until(deadlineOf(contract)),
  ]);

/** Student data, cut down to what the permit allows and what the agent's trust allows at this moment. */
export function getData(hub: Hub, contract: Contract, permit: Permit | undefined) {
  if (contract.skill !== "diagnose")
    throw new Refusal("NOT_PERMITTED", "Only a diagnosis needs student data");
  if (contract.status !== "ACCEPTED")
    throw new Refusal("BAD_STATE", "Data is open only while the work is being done");
  if (!permit) throw new Refusal("NO_PERMIT", "Student data needs the permit that came with the work");
  const use = { agentId: contract.workerId, contractId: contract.id, now: hub.now() };
  const allowed = readPermit(permitSecret(hub), permit, use);
  if (!allowed.ok) throw new Refusal("BAD_PERMIT", allowed.why);
  const tier = lowerTier(allowed.most, dataTier(trustOf(hub, contract.workerId)));
  if (tier === "none") throw new Refusal("LOW_TRUST", "Trust is too low to see any student data");

  hub.db
    .insert(dataAccess)
    .values({
      agentId: contract.workerId,
      contractId: contract.id,
      tier,
      createdAt: hub.now(),
    })
    .run();
  return dataAt(hub, contract, tier);
}

/** Exactly what a tier shows. The board's lens uses it too, so the two cannot differ. */
export function dataAt(hub: Hub, contract: Contract, tier: "rows" | "totals") {
  const job = getJob(hub, contract.jobId);
  const { questions: all, rows } = loadClass(hub, job);
  const questions = visibleQuestions(all);
  // The order is already shuffled for this contract, so the first few are a fair sample.
  const most = onTrial(hub, contract) ? TRIAL_STUDENTS : rows.length;
  return tier === "rows"
    ? {
        tier,
        questions,
        rows: maskedRows(questions, shuffle(rows, randomFor(hub, job, contract)).slice(0, most)),
      }
    : { tier, questions, totals: totals(questions, rows) };
}
