import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { Rule } from "../core/rule";
import { applyEdit, type Edit, measureLight, photoBrief } from "../core/studio/photo";
import { type Look, posterBrief } from "../core/studio/poster";
import { type EndingRule, englishLesson, predictEnglish } from "../core/subjects/english";
import { countWrong } from "../core/subjects/lesson";
import { predictScience, scienceLesson } from "../core/subjects/science";
import { findAgent, trustOf } from "./agents";
import { contractsOfJob } from "./contracts";
import { type Contract, events, type Hub, type Job, jobs, type TaskSkill, trustEvents } from "./db";
import { inWords } from "./reasons";
import { lessonOf, tastes } from "./tasks";

const MOST = 8;
const quoted = (text: string) => `\u201c${text}\u201d`;

function endingInWords(rule: EndingRule): string {
  const lines = rule.map(({ ending, drop, add }) => {
    const cut = drop > 0 ? `drop the last ${drop === 1 ? "letter" : `${drop} letters`} and ` : "";
    return `${ending ? `If it ends in ${quoted(ending)}` : "Otherwise"}, ${cut}add ${quoted(add)}`;
  });
  return rule.length === 1 && !rule[0].ending
    ? lines[0].replace("Otherwise, a", "A").replace("Otherwise, d", "D")
    : lines.join(". ");
}

/** The hub's own test of this work, if it has run. */
const testOf = (hub: Hub, contractId: string) =>
  hub.db
    .select()
    .from(events)
    .where(and(eq(events.contractId, contractId), eq(events.action, "TEST_RULE")))
    .get()?.detail as { matched: number; wrong: number } | undefined;

function poster(hub: Hub, job: Job, done: Contract | undefined) {
  const { shown, hidden } = posterBrief(job.classSeed);
  return {
    kind: "design" as const,
    words: shown,
    longer: done ? hidden : null,
    looks: done ? (done.output as { looks: Look[] }).looks : [],
    picked: tastes(hub).findLast((taste) => taste.jobId === job.id)?.look ?? null,
  };
}

function photo({ classSeed }: Job, done: Contract | undefined) {
  const { photo: before, second, use, subject, ratio } = photoBrief(classSeed);
  const edit = done ? (done.output as Edit) : null;
  const light = (of: typeof before) => measureLight(edit ? applyEdit(of, edit) : of).mean;
  return {
    ...{ kind: "edit_image" as const, use, subject, ratio, edit },
    light: { before: measureLight(before).mean, after: edit && light(before), second: edit && light(second) },
  };
}

function lesson(hub: Hub, job: Job, done: Contract | undefined) {
  const science = job.task === "science" ? scienceLesson(job.classSeed) : null;
  const english = science ? null : englishLesson(job.classSeed);
  const made = science ?? (english as NonNullable<typeof english>);
  const output = done?.output as { rule: unknown; explanation: string } | undefined;
  const found = done && lessonOf(job, output).predict;
  const truth = science
    ? predictScience(science.mistake)
    : predictEnglish((english as NonNullable<typeof english>).mistake);
  const every = [...made.items, ...made.spare];
  return {
    kind: job.task as "science" | "english",
    topic: made.topic,
    quiz: countWrong(made).map(({ ask, right, wrong }) => ({ ask, right, common: wrong[0] ?? null })),
    /** Science is a formula the screen writes as a fraction. English is a sentence. */
    rule: output && science ? (output.rule as Rule) : null,
    ruleText: output && english ? endingInWords(output.rule as EndingRule) : null,
    letters: science && { a: science.about.a, b: science.about.b },
    explanation: output?.explanation ?? null,
    test: done ? (testOf(hub, done.id) ?? null) : null,
    /** Compared by the answers the two rules give, once the work has passed. */
    same: found ? every.every((item) => found(item) === truth(item)) : null,
    /** Written by code from the passed rule, so there is nothing for a Checker to read. */
    practice: found
      ? made.spare.map((item) => ({ ask: item.ask, right: item.right, faulty: found(item) }))
      : [],
  };
}

function taskView(hub: Hub, job: Job) {
  const all = contractsOfJob(hub, job.id);
  const done = all.find((c) => c.status === "PASSED");
  const task = job.task as TaskSkill;
  return {
    id: job.id,
    status: job.status,
    tries: all.map(({ id, workerId, status, reasonCode }) => ({
      id,
      name: findAgent(hub, workerId)?.displayName ?? "",
      trust: trustOf(hub, workerId),
      points: hub.db.select().from(trustEvents).where(eq(trustEvents.contractId, id)).get()?.points ?? null,
      status,
      why: reasonCode ? inWords(reasonCode) : null,
    })),
    result:
      task === "design"
        ? poster(hub, job, done)
        : task === "edit_image"
          ? photo(job, done)
          : lesson(hub, job, done),
  };
}

/** The newest tasks. Old ones stay in Activity. */
export function tasksView(hub: Hub) {
  const newest = hub.db.select().from(jobs).where(isNotNull(jobs.task));
  return newest
    .orderBy(desc(jobs.createdAt), desc(jobs.id))
    .limit(MOST)
    .all()
    .map((job) => taskView(hub, job));
}
export type TaskView = ReturnType<typeof tasksView>[number];

/** The specialist at work at this moment, if any. */
export function taskNow(hub: Hub): { name: string; skill: TaskSkill } | null {
  const open = and(isNotNull(jobs.task), eq(jobs.status, "open"));
  const job = hub.db.select().from(jobs).where(open).get();
  const working =
    job && contractsOfJob(hub, job.id).find((c) => c.status === "OFFERED" || c.status === "ACCEPTED");
  const name = working && findAgent(hub, working.workerId)?.displayName;
  return name ? { name, skill: job.task as TaskSkill } : null;
}

/** One picture for the teacher. The second photo is shown only once the work has passed. */
export function taskPhoto(hub: Hub, jobId: string, which: "before" | "after" | "second") {
  const job = hub.db.select().from(jobs).where(eq(jobs.id, jobId)).get();
  if (job?.task !== "edit_image") return null;
  const made = photoBrief(job.classSeed);
  if (which === "before") return made.photo;
  const done = contractsOfJob(hub, jobId).find((c) => c.status === "PASSED");
  return done ? applyEdit(which === "after" ? made.photo : made.second, done.output as Edit) : null;
}
