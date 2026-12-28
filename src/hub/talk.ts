import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { hiddenQuestions } from "../core/classroom";
import { rightAnswer } from "../core/questions";
import type { Skill } from "../core/schemas";
import { openLesson } from "../core/subjects";
import { SEEN } from "../core/subjects/lesson";
import { type Ask, givesAnswer, mentionsItem, mentionsSum } from "../core/talk";
import { findAgent } from "./agents";
import { contractForWorker, contractsOfJob, TEACHER } from "./contracts";
import { type Contract, contracts, type Hub, type Job, students, talk } from "./db";
import { getJob, loadClass } from "./jobs";
import { isStopped, logDone, Refusal } from "./log";
import { practiceOf } from "./work";

/** Everything the agent is given to answer from. It has seen or written all of it before. */
export type OpenAsk = {
  askId: string;
  contractId: string;
  agentId: string;
  skill: Skill;
  question: string;
  item: number | null;
  work: unknown;
  output: unknown;
};

/** Student names and hidden questions must not reach an agent, even if the teacher types them. */
function checkPrivate(hub: Hub, contract: Contract, text: string): void {
  const rows = hub.db.select().from(students).where(eq(students.jobId, contract.jobId)).all();
  const words = new Set(text.toLowerCase().match(/\p{L}+/gu));
  const named = rows.some(({ realName }) =>
    realName.split(/\s+/).some((part) => words.has(part.toLowerCase())),
  );
  if (named) throw new Refusal("HAS_NAME", "Leave out student names. Agents never see them");
  const job = getJob(hub, contract.jobId);
  if (job.task === "design" || job.task === "edit_image") return; // Nothing here is asked in words.
  const isHidden = job.task
    ? openLesson(job.task, job.classSeed)
        .lesson.items.slice(SEEN)
        .some(({ ask }) => mentionsItem(text, ask))
    : hiddenQuestions(loadClass(hub, job).questions).some((q) => mentionsSum(text, q));
  if (isHidden) throw new Refusal("HAS_HIDDEN_QUESTION", "That is one of the questions kept from the agents");
}

/** The work as the agent had it, without thousands of pixel values. In a class it also gets the right method,
 * which it could not have before its work was judged. */
function forTalking({ task, classSeed }: Job, work: { photo?: { light: number[] } }) {
  if (work.photo) return { ...work, photo: { ...work.photo, light: undefined } };
  if (!task || task === "design" || task === "edit_image") return work;
  return { ...work, rightWay: openLesson(task, classSeed).method };
}

/** The teacher asks an agent about work it has handed in. */
export function askAgent(hub: Hub, contractId: string, { topic, item, text }: Ask): OpenAsk {
  return hub.db.transaction(() => {
    if (isStopped(hub)) throw new Refusal("NETWORK_STOPPED", "Everything is stopped. Resume first");
    const contract = hub.db.select().from(contracts).where(eq(contracts.id, contractId)).get();
    if (!contract?.output) throw new Refusal("BAD_STATE", "You can ask once the work is handed in");
    const agent = findAgent(hub, contract.workerId);
    if (agent?.status !== "active")
      throw new Refusal("NOT_ACTIVE", `${agent?.displayName} is ${agent?.status}, so it cannot answer`);
    if (topic === "hint" && !practiceOf(contract)[(item ?? 0) - 1])
      throw new Refusal("BAD_SHAPE", "There is no such question");
    checkPrivate(hub, contract, text);
    const askId = randomUUID();
    const row = { id: askId, contractId, agentId: contract.workerId, topic, item, question: text };
    hub.db
      .insert(talk)
      .values({ ...row, askedAt: hub.now() })
      .run();
    logDone(hub, {
      actorId: TEACHER,
      action: "ASK",
      reason: text,
      contractId,
      detail: { agentId: agent.id },
    });
    const { work } = contract.input as { work: { photo?: { light: number[] } } };
    const { skill, workerId: agentId, output } = contract;
    return {
      askId,
      contractId,
      agentId,
      skill,
      question: text,
      item,
      work: forTalking(getJob(hub, contract.jobId), work),
      output,
    };
  });
}

/** An agent's answer. It is saved for the teacher to read, and changes nothing else. */
export function sayToTeacher(
  hub: Hub,
  agentId: string,
  { contractId, askId, text }: { contractId: string; askId: string; text: string },
) {
  const contract = contractForWorker(hub, contractId, agentId);
  const open = and(eq(talk.id, askId), eq(talk.contractId, contractId), isNull(talk.closedAt));
  const ask = hub.db.select().from(talk).where(open).get();
  if (!ask) throw new Refusal("NOT_ASKED", "The teacher has no open question like that");
  if (ask.topic === "hint") {
    const question = practiceOf(contract)[(ask.item ?? 0) - 1];
    if (givesAnswer(text, rightAnswer(question)))
      throw new Refusal("GIVES_ANSWER", "The hint gives the answer away");
  }
  hub.db.update(talk).set({ answer: text, closedAt: hub.now() }).where(eq(talk.id, askId)).run();
  return { saved: true };
}

/** Closes a question that got no answer, so nothing can answer it later. */
export const closeAsk = (hub: Hub, askId: string) =>
  hub.db
    .update(talk)
    .set({ closedAt: hub.now() })
    .where(and(eq(talk.id, askId), isNull(talk.closedAt)))
    .run();

export function talkAbout(hub: Hub, jobId: string) {
  const ids = contractsOfJob(hub, jobId).map((contract) => contract.id);
  const rows = hub.db
    .select()
    .from(talk)
    .where(inArray(talk.contractId, ids))
    .orderBy(asc(talk.askedAt))
    .all();
  return rows.map(({ id, contractId, agentId, question, answer, closedAt }) => ({
    ...{ id, contractId, question, answer },
    agent: findAgent(hub, agentId)?.displayName ?? "",
    waiting: closedAt === null,
  }));
}
