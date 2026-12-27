import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { APICallError } from "ai";
import { AiError, type Answer, cassetteName, Llm, type Prompt, type Settings } from "../agents/llm";

const MAX_SENDS = 4;

/** Stops the whole eval cleanly. Everything saved so far is kept. */
export class StopEval extends AiError {}

type Run = { model: string; started: string; calls: number };

/** Counts calls across every run, in a file, so stopping and starting again cannot reset the limit. */
export class CallBudget {
  readonly run: Run;

  constructor(
    private readonly file: string,
    model: string,
    readonly limit: number,
  ) {
    const saved = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Run) : null;
    if (saved && saved.model !== model)
      throw new AiError(
        `This eval was started with ${saved.model}. Do not mix models in one set of results.`,
      );
    this.run = saved ?? { model, started: new Date().toISOString().slice(0, 10), calls: 0 };
  }

  /** Counted before the call, so a crash can never make the total too low. */
  spend(): void {
    if (this.run.calls >= this.limit) throw new StopEval(`Reached the limit of ${this.limit} AI calls`);
    this.run.calls++;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, `${JSON.stringify(this.run, null, 2)}\n`);
  }
}

const bodyOf = (error: AiError) =>
  APICallError.isInstance(error.cause) ? `${error.cause.message} ${error.cause.responseBody ?? ""}` : "";

/** Google names the limit that was hit, such as GenerateRequestsPerDayPerProjectPerModel. */
const isDailyLimit = (error: AiError) => /per\s?day|daily/i.test(bodyOf(error));

function waitFor(error: AiError, sends: number): number {
  const asked = bodyOf(error).match(/retry in ([\d.]+)s/i);
  return Math.min(60, asked ? Number(asked[1]) + 1 : sends * 10) * 1000;
}

/** Records answers like `npm run record`, but a busy provider never uses up one of the agent's tries. */
export class EvalLlm extends Llm {
  constructor(
    private readonly options: Settings & { folder: string; budget: CallBudget; wait?: typeof waitFor },
  ) {
    super({ ...options, mode: "record" });
  }

  override async ask<T>(prompt: Prompt<T>, data: unknown, signal: AbortSignal): Promise<Answer<T>> {
    const { folder, budget, wait = waitFor } = this.options;
    const saved = existsSync(join(folder, cassetteName(prompt, data)));
    for (let sends = 1; ; sends++) {
      if (!saved) budget.spend();
      try {
        return await super.ask(prompt, data, signal);
      } catch (error) {
        if (!(error instanceof AiError)) throw error;
        if (isDailyLimit(error)) throw new StopEval("The AI provider's daily limit was reached");
        if (!error.retry) throw error;
        if (sends === MAX_SENDS)
          throw new StopEval(`The AI provider failed ${sends} times: ${error.message}`);
        await sleep(wait(error, sends), undefined, { signal });
      }
    }
  }
}
