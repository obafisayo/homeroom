import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { APICallError, generateText, type LanguageModel, NoObjectGeneratedError, Output } from "ai";
import canonicalize from "canonicalize";
import type { z } from "zod";

export type Mode = "replay" | "live" | "record";
export type Prompt<T> = { role: string; version: number; system: string; schema: z.ZodType<T> };
export type Answer<T> = { ok: true; output: T } | { ok: false };

const CALL_TIMEOUT_MS = 45_000;
export const CASSETTE_FOLDER = "cassettes";

/** `retry` is true when the same question may work a moment later, such as after a timeout. */
export class AiError extends Error {
  constructor(
    message: string,
    readonly retry = false,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

/** Replay mode was asked something that was never recorded. */
export class MissingAnswer extends AiError {}

/** output is null when the model's reply could not be read, so replay repeats that try too. */
type Saved = { role: string; promptVersion: number; model: string; date: string; output: unknown };

export function cassetteName({ role, version }: Prompt<unknown>, data: unknown): string {
  const text = canonicalize({ role, version, data }) ?? "";
  return `${createHash("sha256").update(text).digest("hex")}.json`;
}

/** Other people's text goes inside the tags. "<" is escaped so no text can close them early. */
export const wrapData = (data: unknown): string =>
  `<data>\n${JSON.stringify(data, null, 1).replaceAll("<", "\\u003c")}\n</data>`;

const whenAborted = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });

export type Settings = {
  mode: Mode;
  model?: LanguageModel;
  modelName?: string;
  folder?: string;
  requestsPerMinute?: number;
};

export class Llm {
  /** Real requests sent, counting failed ones. */
  calls = 0;
  readonly mode: Mode;
  /** Such as google:gemini-3.5-flash-lite. */
  readonly model: string | null;
  private readonly folder: string;
  private nextStart = 0;

  constructor(private readonly settings: Settings) {
    this.mode = settings.mode;
    this.model = settings.modelName ?? null;
    this.folder = settings.folder ?? CASSETTE_FOLDER;
  }

  async ask<T>(prompt: Prompt<T>, data: unknown, signal: AbortSignal): Promise<Answer<T>> {
    signal.throwIfAborted();
    const file = join(this.folder, cassetteName(prompt, data));
    // Recording only fills gaps, so it can carry on after a failure. It also means the same question
    // always gets the same answer. To ask again, raise the prompt version or delete the file.
    if (this.mode === "replay" || (this.mode === "record" && existsSync(file)))
      return this.replay(prompt, file);
    const answer = await this.callModel(prompt, data, signal);
    if (this.mode === "record") this.save(prompt, file, answer);
    return answer;
  }

  private replay<T>({ role, version, schema }: Prompt<T>, file: string): Answer<T> {
    if (!existsSync(file)) {
      throw new MissingAnswer(
        `No saved AI response for the ${role} (prompt version ${version}).\nLooked for: ${file}\n` +
          'To make one, add an API key to .env.local and run "npm run record".',
      );
    }
    const saved = JSON.parse(readFileSync(file, "utf8")) as Saved;
    if (saved.output === null) return { ok: false };
    const read = schema.safeParse(saved.output);
    if (!read.success) throw new AiError(`The saved AI response in ${file} is damaged`);
    return { ok: true, output: read.data };
  }

  private save(prompt: Prompt<unknown>, file: string, answer: Answer<unknown>): void {
    const saved: Saved = {
      role: prompt.role,
      promptVersion: prompt.version,
      model: this.settings.modelName ?? "unknown",
      date: new Date().toISOString().slice(0, 10),
      output: answer.ok ? answer.output : null,
    };
    mkdirSync(this.folder, { recursive: true });
    writeFileSync(file, `${JSON.stringify(saved, null, 2)}\n`);
  }

  private async callModel<T>(prompt: Prompt<T>, data: unknown, signal: AbortSignal): Promise<Answer<T>> {
    const { model } = this.settings;
    if (!model) throw new AiError("No AI model is set");
    await this.waitForTurn(signal);
    const timeout = AbortSignal.timeout(CALL_TIMEOUT_MS);
    const either = AbortSignal.any([signal, timeout]);
    this.calls++;
    try {
      const asking = generateText({
        model,
        system: prompt.system,
        prompt: wrapData(data),
        output: Output.object({ schema: prompt.schema }),
        abortSignal: either,
        maxRetries: 0, // The SDK's own retries would skip the rate limit and the call count.
      });
      // Stop waiting at once, even if the connection ignores the signal.
      const { output } = await Promise.race([asking, whenAborted(either)]);
      return { ok: true, output };
    } catch (error) {
      signal.throwIfAborted();
      if (NoObjectGeneratedError.isInstance(error)) return { ok: false };
      if (timeout.aborted) throw new AiError("The AI took longer than 45 seconds", true);
      if (APICallError.isInstance(error)) {
        const status = error.statusCode ? ` (HTTP ${error.statusCode})` : "";
        throw new AiError(`The AI provider said no${status}: ${error.message}`, error.isRetryable, {
          cause: error,
        });
      }
      throw error;
    }
  }

  /** Spaces requests evenly. Free tiers can allow only a few each minute. */
  private async waitForTurn(signal: AbortSignal): Promise<void> {
    const start = Math.max(Date.now(), this.nextStart);
    this.nextStart = start + 60_000 / (this.settings.requestsPerMinute ?? 5);
    const wait = start - Date.now();
    if (wait <= 0) return;
    await new Promise<void>((resolve, reject) => {
      const stop = () => {
        clearTimeout(timer);
        reject(signal.reason);
      };
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", stop);
        resolve();
      }, wait);
      signal.addEventListener("abort", stop, { once: true });
    });
  }
}

const PROVIDERS: Record<string, { open: (name: string) => LanguageModel; key: string }> = {
  anthropic: { open: (name) => anthropic(name), key: "ANTHROPIC_API_KEY" },
  google: { open: (name) => google(name), key: "GOOGLE_GENERATIVE_AI_API_KEY" },
};

/** Reads the settings in .env.example. Messages name the missing setting and never show a key. */
export const llmFromEnv = (env: Record<string, string | undefined>, record = false): Llm =>
  new Llm(settingsFromEnv(env, record));

export function settingsFromEnv(env: Record<string, string | undefined>, record = false): Settings {
  const mode = record ? "record" : env.LLM_MODE || "replay";
  if (mode === "replay") return { mode };
  if (mode !== "live" && mode !== "record") throw new AiError("LLM_MODE must be replay, live or record");

  const modelName = env.LLM_MODEL ?? "";
  const split = modelName.indexOf(":");
  const provider = PROVIDERS[modelName.slice(0, Math.max(split, 0))];
  if (!provider) throw new AiError("LLM_MODEL must look like anthropic:model-name or google:model-name");
  if (!env[provider.key]) throw new AiError(`${mode} mode needs ${provider.key} in .env.local`);
  const requestsPerMinute = Number(env.LLM_RPM || 5);
  if (!(requestsPerMinute > 0)) throw new AiError("LLM_RPM must be a number above 0");
  return { mode, modelName, model: provider.open(modelName.slice(split + 1)), requestsPerMinute };
}
