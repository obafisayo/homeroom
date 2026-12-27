import { setTimeout as sleep } from "node:timers/promises";
import { AiError, type Answer, Llm, llmFromEnv, MissingAnswer, type Prompt } from "../agents/llm";
import { continueJob, RECORDED_CLASSES } from "../agents/team";
import { stopAll } from "../hub/control";
import { postJob } from "../hub/jobs";
import { isStopped } from "../hub/log";
import { HttpError } from "./http";
import type { Visitor } from "./visitor";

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
  if (error instanceof AiError) return error.message;
  console.error(error);
  return "Something went wrong while the agents were working.";
}

/** Starts a job and returns at once. The agents carry on in the background. */
export function startJob(visitor: Visitor, classNumber: number, llm?: Llm): { jobId: string } {
  const choice = RECORDED_CLASSES.find((c) => c.classSeed === classNumber);
  if (!choice) throw new HttpError(400, "Choose one of the classes on the page.");
  if (visitor.run?.active) throw new HttpError(409, "A job is already running.");
  const { jobId } = postJob(visitor.hub, { teacherName: "Ms Rivera", ...choice });
  const stop = new AbortController();
  const run = { jobId, stop, active: true, problem: null as string | null };
  visitor.run = run;

  const brain = llm ?? (usesRecordings() ? new PausedLlm() : llmFromEnv(process.env));
  const members = new Map(
    [...visitor.team.members].map(([id, member]) => [id, { ...member, llm: brain, signal: stop.signal }]),
  );
  continueJob({ hub: visitor.hub, members }, jobId)
    .then((status) => {
      if (status === "nobody left to hire") run.problem = "No agent is left who can take the next step.";
    })
    .catch((error) => {
      if (!stop.signal.aborted) run.problem = explain(error);
    })
    .finally(() => {
      run.active = false;
    });
  return { jobId };
}

/** The hub is stopped first, so nothing an agent sends after this can count. */
export function stopEverything({ hub, run, lab }: Visitor, reason: string) {
  if (isStopped(hub)) return { ok: true, data: null };
  const reply = stopAll(hub, reason);
  if (reply.ok) {
    run?.stop.abort();
    lab?.abort();
  }
  return reply;
}
