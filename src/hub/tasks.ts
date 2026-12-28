import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { type OwnPhoto, toPhoto } from "../core/studio/own-photo";
import {
  checkEdit,
  checkSecondPhoto,
  type Edit,
  editSchema,
  measureLight,
  photoBrief,
} from "../core/studio/photo";
import {
  checkLongerWords,
  checkPoster,
  describeLook,
  type Look,
  looksSchema,
  MOST_LETTERS,
  posterBrief,
} from "../core/studio/poster";
import { type LessonSkill, openLesson } from "../core/subjects";
import { englishSchema } from "../core/subjects/english";
import { judgeLesson } from "../core/subjects/lesson";
import { mathsSchema } from "../core/subjects/maths";
import { scienceSchema } from "../core/subjects/science";
import { contractsOfJob, createContract, HUB, moveContract, TEACHER } from "./contracts";
import { type Contract, events, type Hub, type Job, jobs, type TaskSkill } from "./db";
import { discover } from "./discovery";
import { getJob, setJobStatus } from "./jobs";
import { isStopped, logDone, Refusal } from "./log";
import { fail, pass } from "./settle";

/** What a specialist hands in for each kind of task. */
export const TASK_FORMATS = {
  design: looksSchema,
  edit_image: editSchema,
  maths: mathsSchema,
  design_class: mathsSchema,
  photo_class: mathsSchema,
  science: scienceSchema,
  english: englishSchema,
};

/** The teacher asks for a kind of work. Discovery chooses the agent, as it does for a class. */
export function postTask(
  hub: Hub,
  task: TaskSkill,
  classSeed: number,
  photo: OwnPhoto | null = null,
): { jobId: string } {
  return hub.db.transaction(() => {
    if (isStopped(hub)) throw new Refusal("NETWORK_STOPPED", "The network is stopped");
    const id = randomUUID();
    // A task has no fraction rule. The column cannot be empty, and nothing reads it for a task.
    const job = { id, teacherName: "Ms Rivera", classSeed, ruleName: "addBoth" as const, task, photo };
    hub.db
      .insert(jobs)
      .values({ ...job, status: "open", createdAt: hub.now() })
      .run();
    if (!offerTask(hub, id, "POST_JOB")) throw new Refusal("NO_AGENT", "No agent can take this task");
    return { jobId: id };
  });
}

function offerTask(hub: Hub, jobId: string, action: "POST_JOB" | "OFFER"): boolean {
  const skill = getJob(hub, jobId).task as TaskSkill;
  const found = discover(hub, { skill, jobId, excludeOwners: [] });
  const [best] = found.ranked;
  if (!best) return false;
  const contract = createContract(hub, { jobId, requesterId: TEACHER, workerId: best.agentId, skill });
  const actorId = action === "POST_JOB" ? TEACHER : HUB;
  const reason = `${best.displayName} ranked first for ${skill}`;
  logDone(hub, { actorId, action, reason, contractId: contract.id, detail: found });
  return true;
}

/** After failed or missing work, the network asks the next specialist. With nobody left, the task ends. */
export function hireNextForTask(hub: Hub, jobId: string): void {
  if (offerTask(hub, jobId, "OFFER")) return;
  const blamed = contractsOfJob(hub, jobId).some((c) => c.status === "FAILED" || c.status === "EXPIRED");
  setJobStatus(hub, jobId, blamed ? "failed" : "cancelled");
}

/** Closes a task whose agents cannot go on, such as when the AI is down. Nobody is blamed. */
export function endTask(hub: Hub, jobId: string): void {
  const job = getJob(hub, jobId);
  if (!job.task || job.status !== "open") return;
  for (const contract of contractsOfJob(hub, jobId))
    if (contract.status === "OFFERED" || contract.status === "ACCEPTED")
      moveContract(hub, contract, "CANCELLED", { reasonCode: "NOT_ANSWERED" });
  setJobStatus(hub, jobId, "cancelled");
}

/** What the teacher picked before, newest last. Told to the next designer, and used for nothing else. */
export function tastes(hub: Hub): { jobId: string; look: number; likes: string[] }[] {
  const picks = and(eq(events.action, "TASTE"), eq(events.result, "done"));
  const all = hub.db.select().from(events).where(picks).orderBy(asc(events.seq)).all();
  return all.map((event) => event.detail as { jobId: string; look: number; likes: string[] });
}

/** The photo a job is about. A person's own photo has no second shot to test with. */
export function photoFor({ classSeed, photo: own }: Pick<Job, "classSeed" | "photo">) {
  if (!own) return photoBrief(classSeed);
  const about = { use: "the person's own photo", subject: "the part the person marked", ratio: own.ratio };
  return { ...about, photo: toPhoto(own), second: null };
}

/** Builds what the specialist may see. Longer words, the second photo and hidden questions stay here. */
export function buildTaskWork(hub: Hub, { task, classSeed, photo: own }: Job): unknown {
  if (task === "design") {
    const liked = tastes(hub).slice(-3);
    return {
      words: posterBrief(classSeed).shown,
      mostLetters: MOST_LETTERS,
      liked: liked.map((t) => t.likes),
    };
  }
  if (task === "edit_image") {
    const { use, ratio, subject, photo } = photoFor({ classSeed, photo: own });
    return { use, ratio, subject, photo, light: measureLight(photo) };
  }
  return openLesson(task as LessonSkill, classSeed).work;
}

/** Measures what was made. The last part of each check uses something the agent never saw. */
function studioProblems({ task, classSeed, photo: own }: Job, output: unknown) {
  if (task === "design") {
    const { shown, hidden } = posterBrief(classSeed);
    const { looks } = output as { looks: Look[] };
    return [...checkPoster(looks, shown), ...checkLongerWords(looks, hidden)];
  }
  const { photo, second, ratio } = photoFor({ classSeed, photo: own });
  const hidden = second ? checkSecondPhoto(second, output as Edit) : [];
  return [...checkEdit(photo, ratio, output as Edit), ...hidden];
}

/** Code judges a task alone, so there is no Checker to hire. */
export function settleTask(hub: Hub, contract: Contract): void {
  const job = getJob(hub, contract.jobId);
  const entry = { actorId: HUB, contractId: contract.id };
  let failed: string | null;
  if (job.task === "design" || job.task === "edit_image") {
    const problems = studioProblems(job, contract.output);
    const reason = `${problems.length} problems found`;
    logDone(hub, { ...entry, action: "CHECK_TASK", reason, detail: problems });
    failed = problems[0]?.code ?? null;
  } else {
    const { lesson, predict } = openLesson(job.task as LessonSkill, job.classSeed);
    const { rule } = contract.output as { rule: unknown };
    const result = judgeLesson(lesson, predict(rule));
    const reason = "Ran the rule on answers the agent never saw";
    logDone(hub, { ...entry, action: "TEST_RULE", reason, detail: result });
    if (result.verdict === "NOT_ENOUGH_EVIDENCE") {
      moveContract(hub, contract, "CANCELLED", { reasonCode: "NOT_ENOUGH_EVIDENCE" });
      setJobStatus(hub, job.id, "cancelled");
      return;
    }
    failed = result.verdict === "FAILED" ? "LOW_COVERAGE" : null;
  }
  if (failed) {
    fail(hub, contract, failed);
    hireNextForTask(hub, job.id);
  } else {
    pass(hub, contract);
    setJobStatus(hub, job.id, "ready");
  }
}

/** The teacher says which poster they prefer. Both had passed, and nobody's trust changes. */
export function pickTaste(hub: Hub, jobId: string, look: number): void {
  const job = getJob(hub, jobId);
  const done = contractsOfJob(hub, jobId).find((c) => c.status === "PASSED");
  const picked = job.task === "design" && (done?.output as { looks: Look[] } | undefined)?.looks[look];
  if (!done || !picked) throw new Refusal("BAD_STATE", "There is no finished poster to pick");
  logDone(hub, {
    actorId: TEACHER,
    action: "TASTE",
    reason: `Prefers poster ${look + 1}`,
    contractId: done.id,
    detail: { jobId, look, likes: describeLook(picked) },
  });
}
