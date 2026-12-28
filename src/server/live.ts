import { setTimeout as sleep } from "node:timers/promises";
import { APICallError } from "ai";
import { AiError, type Answer, Llm, type Prompt, settingsFromEnv } from "../agents/llm";
import { HttpError } from "./http";

const NO_KEY = "New classes need live AI, and this copy has no AI key. Classes 1 to 5 use saved answers.";

const WAITS_MS = [2_000, 5_000, 10_000];
/** After this long without an answer, more waiting rarely helps. The person is told instead. */
const PATIENCE_MS = 50_000;

/** Waits and asks again when the provider is busy, so that never uses up one of the agent's three tries. */
export class PatientLlm extends Llm {
  waits = WAITS_MS;
  /** Why the last request failed, for the host's health check: a status code or "timeout". Null once one works. */
  trouble: string | null = null;

  override async ask<T>(prompt: Prompt<T>, data: unknown, signal: AbortSignal): Promise<Answer<T>> {
    const start = Date.now();
    for (let tries = 0; ; tries++) {
      try {
        const answer = await super.ask(prompt, data, signal);
        this.trouble = null;
        return answer;
      } catch (error) {
        if (!(error instanceof AiError)) throw error;
        const status = APICallError.isInstance(error.cause) ? error.cause.statusCode : null;
        this.trouble = status ? `HTTP ${status}` : "timeout";
        const wait = this.waits[tries];
        const giveUp = wait === undefined || Date.now() - start + wait > PATIENCE_MS;
        // Not marked for retry, or the agent would start the whole wait again.
        if (!error.retry || giveUp) throw new AiError(error.message, false, { cause: error.cause });
        await sleep(wait, undefined, { signal });
      }
    }
  }
}

// Next.js loads routes separately, and every live request must wait in the same queue.
const store = globalThis as typeof globalThis & { homeroomLive?: PatientLlm | null };

/** Real AI for work that has no saved answers, even when classes 1 to 5 are replayed. Null without a key. */
export function liveAi(): PatientLlm | null {
  if (store.homeroomLive === undefined) store.homeroomLive = openLive(process.env);
  return store.homeroomLive;
}

export function openLive(env: Record<string, string | undefined>): PatientLlm | null {
  const LLM_MODEL = env.LLM_MODEL || "google:gemini-3.5-flash-lite";
  try {
    return new PatientLlm(
      settingsFromEnv({ ...env, LLM_MODEL, LLM_MODE: "live", LLM_RPM: env.LLM_RPM || "12" }),
    );
  } catch (error) {
    if (error instanceof AiError) return null;
    throw error;
  }
}

export function needLive(): Llm {
  const llm = liveAi();
  if (!llm) throw new HttpError(409, NO_KEY);
  return llm;
}
