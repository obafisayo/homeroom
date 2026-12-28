import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AiError, Llm, MissingAnswer, settingsFromEnv } from "../agents/llm";
import { CallBudget, EvalLlm, StopEval } from "./ask";
import { type Results, STORY_TARGET, summarise } from "./summary";
import { attackTrial, classFor, diagnosisTrial, honestTrial, TRIALS } from "./trials";

// Usage: npm run eval                  measures with a real model, or carries on where it stopped
//        npm run eval -- --report      works the numbers out again from the saved answers, with no key

type Say = (text: string) => void;

/** Runs a trial from saved answers, asking the live model only for the missing ones. */
export function measureWith(folder: string, live: EvalLlm | null) {
  const saved = new Llm({ mode: "replay", folder: join(folder, "answers") });
  return async <T>(trial: (llm: Llm) => Promise<T>): Promise<T | null> => {
    for (let pass = 1; ; pass++) {
      try {
        return await trial(saved);
      } catch (error) {
        if (!(error instanceof MissingAnswer)) throw error;
        if (!live) return null;
        if (pass > 3) throw new StopEval("The same test ran out of time 3 times");
        await trial(live);
      }
    }
  };
}

/** `live` is null when only reporting. Results always come from replaying what was saved. */
export async function runEval(folder: string, live: EvalLlm | null, say: Say = console.log) {
  const measure = measureWith(folder, live);

  const rows: Pick<Results, "diagnosis" | "honest" | "attack"> = { diagnosis: [], honest: [], attack: [] };
  const stories = () => rows.honest.reduce((sum, row) => sum + row.stories, 0);
  let stopped: string | null = null;
  try {
    // The three measures take turns, so an early stop leaves some of each.
    for (let index = 0; index < TRIALS; index++) {
      const choice = classFor(index);
      const diagnosis = await measure((llm) => diagnosisTrial(llm, choice));
      if (diagnosis) rows.diagnosis.push(diagnosis);
      const attack = await measure((llm) => attackTrial(llm, index));
      if (attack) rows.attack.push(attack);
      if (diagnosis?.result === "PASSED" && stories() < STORY_TARGET) {
        const honest = await measure((llm) => honestTrial(llm, choice));
        if (honest) rows.honest.push(honest);
      }
      say(
        `Class ${choice.classSeed}: ${diagnosis?.result}, attack ${attack?.outcome}, ${stories()} honest stories`,
      );
    }
  } catch (error) {
    if (!(error instanceof StopEval)) throw error;
    stopped = error.message;
  }
  return { rows, stopped };
}

export function writeResults(folder: string, results: Results): void {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "results.json"), `${JSON.stringify(results, null, 2)}\n`);
  writeFileSync(join(folder, "summary.md"), summarise(results));
}

async function main(): Promise<void> {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const folder = "results";
  const runFile = join(folder, "run.json");
  let live: EvalLlm | null = null;
  if (!process.argv.includes("--report")) {
    const settings = settingsFromEnv(process.env, true);
    const limit = Number(process.env.EVAL_MAX_CALLS || 200);
    if (!(limit > 0)) throw new AiError("EVAL_MAX_CALLS must be a number above 0");
    const budget = new CallBudget(runFile, settings.modelName ?? "unknown", limit);
    console.log(`${settings.modelName}: ${budget.run.calls} of ${limit} calls already used`);
    live = new EvalLlm({ ...settings, folder: join(folder, "answers"), budget });
  } else if (!existsSync(runFile)) throw new AiError("Nothing has been measured yet");

  const { rows, stopped } = await runEval(folder, live);
  const run = JSON.parse(readFileSync(runFile, "utf8")) as Pick<Results, "model" | "started" | "calls">;
  writeResults(folder, { ...run, ...rows });
  console.log(`\n${run.calls} AI calls in total. Results are in ${folder}/summary.md`);
  if (stopped) {
    console.log(`Stopped early: ${stopped}. Everything is saved. Run it again to carry on.`);
    process.exitCode = 1;
  }
}

if (process.argv[1]?.replaceAll("\\", "/").includes("src/eval/index"))
  main().catch((error) => {
    console.error(error instanceof AiError ? `\n${error.message}` : error);
    process.exitCode = 1;
  });
