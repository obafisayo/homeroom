import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { APICallError } from "ai";
import { AiError, type Answer, Llm, llmFromEnv, MissingAnswer, type Prompt } from "../agents/llm";
import { continueJob, type Member, RECORDED_CLASSES } from "../agents/team";
import type { NewClass } from "../core/new-class";
import type { OwnPhoto } from "../core/studio/own-photo";
import { pause, resume, stopAll } from "../hub/control";
import type { TaskSkill } from "../hub/db";
import { type AnswerEdit, getJob, postJob } from "../hub/jobs";
import { isStopped } from "../hub/log";
import { endTask, postTask } from "../hub/tasks";
import { HttpError } from "./http";
import { needLive } from "./live";
import type { Run, Visitor } from "./visitor";

const PAUSE_MS = 1500;

/** Recorded answers return at once, so nobody could press Stop in time. Only the screens use this pause. */
export class PausedLlm extends Llm {
  constructor(private readonly pauseMs = PAUSE_MS) {
    super({ mode: "replay" });
  }
  override async ask<T>(prompt: Prompt<T>, data: unknown, signal: AbortSignal): Promise<Answer<T>> {
    await sleep(this.pauseMs, undefined, { signal });
    return super.ask(prompt, data, signal);
  }
}

export const usesRecordings = () => llmFromEnv(process.env).mode === "replay";

/** Turns any failure into one plain sentence. File paths and details stay on the server. */
function explain(error: unknown): string {
  if (error instanceof MissingAnswer) return "There is no recorded AI response for this step.";
  if (error instanceof AiError && APICallError.isInstance(error.cause)) {
    console.error(error.message); // The provider's own words can name the account, so they stay here.
    return "The live AI is busy or has reached its limit. Try again in a minute, or pin classes 1 to 5.";
  }
  if (error instanceof AiError) return error.message;
  console.error(error);
  return "Something went wrong while the agents were working.";
}

/** Starts a job and returns at once. The agents carry on in the background. */
export function startJob(
  visitor: Visitor,
  classNumber: number,
  llm?: Llm,
  edits?: AnswerEdit[],
  made?: NewClass,
  task?: TaskSkill,
  photo?: OwnPhoto,
): { jobId: string } {
  const choice = task ? undefined : (made ?? RECORDED_CLASSES.find((c) => c.classSeed === classNumber));
  if (!choice && !task) throw new HttpError(400, "Choose one of the classes on the page.");
  if (visitor.run?.active) throw new HttpError(409, "A job is already running.");
  // A new class has no saved answers, so only real AI can work on it.
  const brain =
    llm ?? (made || task ? needLive() : usesRecordings() ? new PausedLlm() : llmFromEnv(process.env));
  const { jobId } = choice
    ? postJob(visitor.hub, { teacherName: "Ms Rivera", ...choice, edits })
    : postTask(visitor.hub, task as TaskSkill, classNumber, photo);
  const stop = new AbortController();
  const agents = new Map([...visitor.team.members.keys()].map((id) => [id, new AbortController()]));
  const members = new Map<string, Member>();
  const add = (id: string, member: Member) => {
    if (!agents.has(id)) agents.set(id, new AbortController());
    const own = () => (agents.get(id) as AbortController).signal;
    const worker: Member = {
      ...member,
      llm: brain,
      // Read each time work starts, because a resumed agent gets a new signal.
      get paused() {
        return own();
      },
      get signal() {
        return AbortSignal.any([stop.signal, own()]);
      },
    };
    members.set(id, worker);
  };
  for (const [id, member] of visitor.team.members) add(id, member);
  const run: Run = { jobId, stop, agents, add, active: true, problem: null };
  visitor.run = run;
  continueJob({ hub: visitor.hub, members }, jobId)
    .then((status) => {
      if (status === "nobody left to hire") run.problem = "No agent is left who can take the next step.";
    })
    .catch((error) => {
      if (!stop.signal.aborted) run.problem = explain(error);
      endTask(visitor.hub, jobId); // Or the next specialist's offer would stay open with nobody to answer it.
    })
    .finally(() => {
      run.active = false;
      if (run.problem) visitor.problems?.set(jobId, run.problem);
      startNext(visitor, llm);
    });
  return { jobId };
}

const MOST_WAITING = 6;

/** Pins classes to the board. They run one after another, so trust from one job counts in the next. */
export function pinClasses(
  visitor: Visitor,
  classNumbers: number[],
  llm?: Llm,
  edits?: AnswerEdit[],
): { pinned: number } {
  if (!classNumbers.every((number) => RECORDED_CLASSES.some((c) => c.classSeed === number)))
    throw new HttpError(400, "Choose one of the classes on the page.");
  return addToQueue(
    visitor,
    classNumbers.map((classNumber) => ({ classNumber, edits })),
    llm,
  );
}

/** Pins a class made a moment ago. It waits its turn like any other. */
export const pinNewClass = (visitor: Visitor, made: NewClass, llm?: Llm): { pinned: number } =>
  addToQueue(visitor, [{ classNumber: made.classSeed, made }], llm);

/** Asks a specialist for work. It waits its turn like a class. */
export const pinTask = (
  visitor: Visitor,
  task: Pick<Task, "classNumber" | "task" | "photo">,
  llm?: Llm,
): { pinned: number } => addToQueue(visitor, [task], llm);

type Task = Omit<NonNullable<Visitor["queue"]>[number], "id">;

function addToQueue(visitor: Visitor, tasks: Task[], llm?: Llm): { pinned: number } {
  if (isStopped(visitor.hub)) throw new HttpError(409, "Everything is stopped. Resume first.");
  visitor.queue ??= [];
  if (visitor.queue.length + tasks.length > MOST_WAITING)
    throw new HttpError(409, `At most ${MOST_WAITING} tasks can wait at once.`);
  visitor.queue.push(...tasks.map((task) => ({ id: randomUUID(), ...task })));
  startNext(visitor, llm);
  return { pinned: tasks.length };
}

function startNext(visitor: Visitor, llm?: Llm): void {
  if (visitor.run?.active || isStopped(visitor.hub)) return;
  const next = visitor.queue?.shift();
  if (next) startJob(visitor, next.classNumber, llm, next.edits, next.made, next.task, next.photo);
}

/** The hub refuses the agent first. Then the AI call it is waiting for is cut off. */
export function pauseAgent({ hub, run }: Visitor, agentId: string, reason: string) {
  const reply = pause(hub, agentId, reason);
  if (reply.ok && run) {
    run.agents.get(agentId)?.abort();
    // Pausing the agent that leads the job stops the whole job.
    if (getJob(hub, run.jobId).status === "stopped") run.stop.abort();
  }
  return reply;
}

export function resumeAgent({ hub, run }: Visitor, agentId: string, reason: string) {
  const reply = resume(hub, agentId, reason);
  if (reply.ok) run?.agents.set(agentId, new AbortController());
  return reply;
}

/** The hub is stopped first, so nothing an agent sends after this can count. */
export function stopEverything(visitor: Visitor, reason: string) {
  const { hub, run, lab, asking } = visitor;
  if (isStopped(hub)) return { ok: true, data: null };
  visitor.queue = []; // Nothing starts by itself after a person resumes.
  const reply = stopAll(hub, reason);
  if (reply.ok) {
    run?.stop.abort();
    lab?.abort();
    asking?.abort();
  }
  return reply;
}
