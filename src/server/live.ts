import { setTimeout as sleep } from "node:timers/promises";
import { AiError, type Answer, Llm, type Prompt, settingsFromEnv } from "../agents/llm";
import { HttpError } from "./http";

const NO_KEY = "New classes need live AI, and this copy has no AI key. Classes 1 to 5 use saved answers.";

const WAITS_MS = [2_000, 5_000, 10_000, 20_000];

/** Waits and asks again when the provider is busy, so that never uses up one of the agent's three tries. */
export class PatientLlm extends Llm {
  waits = WAITS_MS;
  override async ask<T>(prompt: Prompt<T>, data: unknown, signal: AbortSignal): Promise<Answer<T>> {
    for (const wait of this.waits) {
      try {
        return await super.ask(prompt, data, signal);
      } catch (error) {
        if (!(error instanceof AiError && error.retry)) throw error;
        await sleep(wait, undefined, { signal });
      }
    }
    return super.ask(prompt, data, signal);
  }
}

// Next.js loads routes separately, and every live request must wait in the same queue.
const store = globalThis as typeof globalThis & { homeroomLive?: Llm | null };

/** Real AI for work that has no saved answers, even when classes 1 to 5 are replayed. Null without a key. */
export function liveAi(): Llm | null {
  if (store.homeroomLive === undefined) store.homeroomLive = openLive(process.env);
  return store.homeroomLive;
}

export function openLive(env: Record<string, string | undefined>): Llm | null {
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
