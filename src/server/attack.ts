import { llmFromEnv } from "../agents/llm";
import { ATTACKS } from "../attacks/list";
import type { AttackResult } from "../attacks/report";
import { isStopped } from "../hub/log";
import { HttpError } from "./http";
import type { Visitor } from "./visitor";

/** Runs one attack for real, on a fresh network of its own. The visitor's network is never touched. */
export async function runAttack(visitor: Visitor, name: string): Promise<AttackResult> {
  if (!Object.hasOwn(ATTACKS, name)) throw new HttpError(404, "There is no such attack.");
  if (isStopped(visitor.hub)) throw new HttpError(409, "Everything is stopped. Resume first.");
  if (visitor.lab) throw new HttpError(409, "An attack is already running.");
  const stop = new AbortController();
  visitor.lab = stop;
  try {
    return await ATTACKS[name](llmFromEnv(process.env), stop.signal);
  } catch (error) {
    if (stop.signal.aborted) throw new HttpError(409, "Stopped before the attack finished.");
    throw error;
  } finally {
    visitor.lab = null;
  }
}
