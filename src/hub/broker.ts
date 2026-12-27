import { type Answers, visibleQuestions } from "../core/classroom";
import { sameValue } from "../core/fraction";
import { type Question, rightAnswer, shuffle } from "../core/questions";
import { dataTier } from "../core/trust";
import { trustOf } from "./agents";
import { type Contract, dataAccess, type Hub } from "./db";
import { getJob, loadClass } from "./jobs";
import { Refusal } from "./log";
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

/** Student data, cut down to what the agent's trust allows at this moment. */
export function getData(hub: Hub, contract: Contract) {
  if (contract.skill !== "diagnose")
    throw new Refusal("NOT_PERMITTED", "Only a diagnosis needs student data");
  if (contract.status !== "ACCEPTED")
    throw new Refusal("BAD_STATE", "Data is open only while the work is being done");
  const tier = dataTier(trustOf(hub, contract.workerId));
  if (tier === "none") throw new Refusal("LOW_TRUST", "Trust is too low to see any student data");

  const job = getJob(hub, contract.jobId);
  const { questions: all, rows } = loadClass(hub, job);
  const questions = visibleQuestions(all);
  hub.db
    .insert(dataAccess)
    .values({
      agentId: contract.workerId,
      contractId: contract.id,
      tier,
      createdAt: hub.now(),
    })
    .run();
  return tier === "rows"
    ? {
        tier,
        questions,
        rows: maskedRows(questions, shuffle(rows, randomFor(hub, job, contract))),
      }
    : { tier, questions, totals: totals(questions, rows) };
}
