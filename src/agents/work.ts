import { z } from "zod";
import type { AgentClient } from "./client";
import { AiError, type Llm, type Prompt } from "./llm";

/** What every agent is given. It has no way to reach the hub except its client. */
export type Tools = {
  name: string;
  client: AgentClient;
  llm: Llm;
  now: () => number;
  /** Aborted when a person stops the network. */
  signal: AbortSignal;
  say: (text: string) => void;
};

export const MAX_TRIES = 3; // One try and two retries.
export const STOP_BEFORE_MS = 60_000;
const UNREADABLE = "The reply was not in the agreed format";

/** Accepts an offer and returns the work, in the shape this agent expects. */
export async function accept<T>({ client }: Tools, contractId: string, work: z.ZodType<T>) {
  return client.request("ACCEPT", { contractId }, z.object({ deadline: z.number(), work }));
}

const settled = z.object({ status: z.string(), reasonCode: z.string().nullable() });

export async function submit({ client, say }: Tools, contractId: string, output: unknown): Promise<void> {
  const { status, reasonCode } = await client.request("SUBMIT", { contractId, output }, settled);
  say(`Handed in. The hub says ${status}${reasonCode ? ` (${reasonCode})` : ""}`);
}

export async function decline(
  { client, say }: Tools,
  contractId: string,
  reasonCode: "CANNOT_MEET_CHECKS" | "NO_RULE_FOUND",
): Promise<void> {
  const reply = await client.send("DECLINE", { contractId, reasonCode });
  say(reply.ok ? `Declined: ${reasonCode}` : `Could not decline: ${reply.reasonCode}`);
}

/** Either good work, or a note for the AI about what to fix and a short reason for people. */
export type Judgement<R> = { good: R } | { fix: unknown; why: string };

type Job<T, R> = {
  contractId: string;
  deadline: number;
  prompt: Prompt<T>;
  data: object;
  judge: (output: T) => Judgement<R>;
  giveUp: "CANNOT_MEET_CHECKS" | "NO_RULE_FOUND";
};

/** Asks, checks and asks again. If it runs out of tries or time it declines and returns null. */
export async function askUntilGood<T, R>(tools: Tools, job: Job<T, R>): Promise<R | null> {
  const { llm, name, now, say } = tools;
  const timeLeft = () => job.deadline - now() - STOP_BEFORE_MS;
  const outOfTime = AbortSignal.timeout(Math.max(0, timeLeft()));
  const signal = AbortSignal.any([tools.signal, outOfTime]);
  let answers = 0;
  let fix: unknown = null;

  for (let tries = 1; tries <= MAX_TRIES && timeLeft() > 0; tries++) {
    try {
      // The name and answer number are in the question, so each has its own saved response.
      const data = { agent: name, attempt: answers + 1, ...job.data, fix };
      const answer = await llm.ask(job.prompt, data, signal);
      answers++;
      const judged = answer.ok ? job.judge(answer.output) : { fix: UNREADABLE, why: UNREADABLE };
      if ("good" in judged) {
        say(`Passed its own checks on try ${tries}`);
        return judged.good;
      }
      fix = judged.fix;
      say(`Try ${tries} was not good enough: ${judged.why}`);
    } catch (error) {
      if (outOfTime.aborted && !tools.signal.aborted) break;
      const again = error instanceof AiError && error.retry && tries < MAX_TRIES;
      if (!again) {
        await decline(tools, job.contractId, "CANNOT_MEET_CHECKS");
        throw error;
      }
      say(`Try ${tries} failed: ${error.message}`);
    }
  }
  if (timeLeft() <= 0) say("Less than a minute left, so it stops here");
  await decline(tools, job.contractId, timeLeft() <= 0 ? "CANNOT_MEET_CHECKS" : job.giveUp);
  return null;
}
