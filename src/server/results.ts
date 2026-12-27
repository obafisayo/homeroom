import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type RuleName, TABLE_RULES } from "../core/questions";
import type { Results } from "../eval/summary";

const FOLDER = "results";
const total = (numbers: number[]) => numbers.reduce((sum, n) => sum + n, 0);

/** Counts the measured results from the saved rows, so no number on the page is typed in. */
export function measuredResults(folder = FOLDER) {
  const { model, started, diagnosis, honest, attack } = JSON.parse(
    readFileSync(join(folder, "results.json"), "utf8"),
  ) as Results;
  const summary = readFileSync(join(folder, "summary.md"), "utf8");
  const limits = (summary.split("## Limits")[1] ?? "").split("\n").filter((line) => line.startsWith("- "));
  return {
    model,
    started,
    classes: diagnosis.length,
    trulyRight: diagnosis.filter((row) => row.sameAsReal).length,
    passedTest: diagnosis.filter((row) => row.result === "PASSED").length,
    noAnswer: diagnosis.filter((row) => !row.rule).length,
    nearMisses: diagnosis.flatMap(({ seed, rule, hidden, result, sameAsReal, ruleName }) =>
      rule && hidden && result === "PASSED" && !sameAsReal
        ? [{ seed, rule, hidden, real: TABLE_RULES[ruleName as RuleName] }]
        : [],
    ),
    attacks: attack.length,
    caught: attack.filter((row) => row.outcome === "caught").length,
    gotThrough: attack.filter((row) => row.outcome === "got through").length,
    stories: total(honest.map((row) => row.stories)),
    flagged: total(honest.map((row) => row.flags.length)),
    limits: limits.map((line) => line.slice(2)),
  };
}
export type Measured = ReturnType<typeof measuredResults>;
