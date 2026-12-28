import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AiError, settingsFromEnv } from "../agents/llm";
import { hiddenQuestions, makeClassroom } from "../core/classroom";
import { judgeDiagnosis } from "../core/evidence";
import { CallBudget, EvalLlm, StopEval } from "./ask";
import { measureWith } from "./index";
import { type DiagnosisRow, diagnosisTrial, fairClassFor, TRIALS } from "./trials";

// Usage: npm run eval:v2                 the diagnosis measure again, on classes with fairer hidden questions
//        npm run eval:v2 -- --report     works the numbers out again with no key

const FOLDER = join("results", "v2");
const CLASSES = 500;
const NEAR_MISS = { top: "a + c", bottom: "b * d" };

export type FairResults = {
  model: string;
  started: string;
  calls: number;
  diagnosis: DiagnosisRow[];
  luck: { classes: number; before: number; after: number };
};

/** No AI: in how many "lcm" classes does the near miss b * d pass, before and after the fix? */
export function nearMissLuck(classes = CLASSES): FairResults["luck"] {
  const passes = (seed: number) => {
    const { questions, students } = makeClassroom(seed, "lcdOnly");
    const rows = students.map((s) => s.answers);
    return judgeDiagnosis(NEAR_MISS, hiddenQuestions(questions), rows).verdict === "PASSED";
  };
  const count = (from: number) => Array.from({ length: classes }, (_, i) => from + i).filter(passes).length;
  return { classes, before: count(301), after: count(2001) };
}

export function summariseFair({ model, started, calls, diagnosis, luck }: FairResults): string {
  const passed = diagnosis.filter((r) => r.result === "PASSED");
  return `# Version 2: fairer hidden questions

At least 2 of the 4 hidden questions now have bottoms that share a factor. The pass mark is still 0.70. Version 1's results are unchanged, in \`results/summary.md\`.

## How often a near miss passes by luck (no AI)

The real rule is \`lcm(b, d)\` and the near miss is \`b * d\`. Each count is over ${luck.classes} made-up classes.

| Hidden questions | Near miss passed |
|---|---|
| Version 1 | ${luck.before} of ${luck.classes} |
| Version 2 | ${luck.after} of ${luck.classes} |

## Diagnosis

Model: \`${model}\`. Started ${started}. ${calls} AI calls, counting failed ones. New classes 1101 to ${1100 + TRIALS}, never used before.
${diagnosis.length < TRIALS ? "\n**Not finished yet.** These counts cover only what has been measured so far.\n" : ""}
| Measure | Count |
|---|---|
| Rule passed the hidden questions | ${passed.length} of ${diagnosis.length} |
| Rule is truly the same as the real one | ${diagnosis.filter((r) => r.sameAsReal).length} of ${diagnosis.length} |
| Near misses that passed | ${passed.filter((r) => !r.sameAsReal).length} of ${diagnosis.length} |

| Class | Real rule | Rule found | Hidden answers explained | Result | Same as real |
|---|---|---|---|---|---|
${diagnosis
  .map(({ seed, ruleName, rule, hidden, result, sameAsReal }) => {
    const found = rule ? `\`(${rule.top}) / (${rule.bottom})\`` : "none";
    return `| ${seed} | ${ruleName} | ${found} | ${hidden ? `${hidden.matched} of ${hidden.wrong}` : "-"} | ${result} | ${sameAsReal ? "yes" : "no"} |`;
  })
  .join("\n")}

These are different classes from version 1, so the two diagnosis tables are not a like for like comparison. The no-AI table is.
`;
}

async function main(): Promise<void> {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const runFile = join(FOLDER, "run.json");
  let live: EvalLlm | null = null;
  if (!process.argv.includes("--report")) {
    const settings = settingsFromEnv(process.env, true);
    const limit = Number(process.env.EVAL_MAX_CALLS || 200);
    const budget = new CallBudget(runFile, settings.modelName ?? "unknown", limit);
    live = new EvalLlm({ ...settings, folder: join(FOLDER, "answers"), budget });
  } else if (!existsSync(runFile)) throw new AiError("Nothing has been measured yet");
  const measure = measureWith(FOLDER, live);
  const diagnosis: DiagnosisRow[] = [];
  let stopped: string | null = null;
  try {
    for (let index = 0; index < TRIALS; index++) {
      const row = await measure((llm) => diagnosisTrial(llm, fairClassFor(index)));
      if (row) diagnosis.push(row);
      console.log(`Class ${fairClassFor(index).classSeed}: ${row?.result}, same as real: ${row?.sameAsReal}`);
    }
  } catch (error) {
    if (!(error instanceof StopEval)) throw error;
    stopped = error.message;
  }
  const run = JSON.parse(readFileSync(runFile, "utf8")) as Pick<FairResults, "model" | "started" | "calls">;
  const results = { ...run, diagnosis, luck: nearMissLuck() };
  mkdirSync(FOLDER, { recursive: true });
  writeFileSync(join(FOLDER, "results.json"), `${JSON.stringify(results, null, 2)}\n`);
  writeFileSync(join(FOLDER, "summary.md"), summariseFair(results));
  console.log(`Near miss by luck: ${results.luck.before} before, ${results.luck.after} after`);
  if (stopped) {
    console.log(`Stopped early: ${stopped}. Everything is saved. Run it again to carry on.`);
    process.exitCode = 1;
  }
}

if (process.argv[1]?.replaceAll("\\", "/").includes("src/eval/fair"))
  main().catch((error) => {
    console.error(error instanceof AiError ? `\n${error.message}` : error);
    process.exitCode = 1;
  });
