import { makeClassroom } from "./classroom";
import { sameValue } from "./fraction";
import { type Op, RULE_NAMES, type RuleName, rightAnswer, TABLE_RULES } from "./questions";
import { applyRule, type Rule } from "./rule";

/** The mistake a new class makes. `by` says who chose it. HUB ONLY, except in the teacher's view once the finding is settled. */
export type SecretMistake = Rule & { op: Op; by: "network" | "teacher" };
export type NewClass = { classSeed: number; ruleName: RuleName; mistake: SecretMistake };

/** Mistakes the network can hide in a new class. The five measured ones, and others like them. */
export const HIDDEN_MISTAKES: (Rule & { op: Op })[] = [
  ...Object.values(TABLE_RULES),
  { op: "+", top: "a + c", bottom: "b * d" },
  { op: "+", top: "a + c", bottom: "min(b, d)" },
  { op: "+", top: "a * c", bottom: "b * d" },
  { op: "-", top: "abs(a - c)", bottom: "max(b, d)" },
  { op: "-", top: "abs(a - c)", bottom: "b * d" },
  { op: "*", top: "a + c", bottom: "b + d" },
  { op: "*", top: "a * c", bottom: "b + d" },
  { op: "*", top: "a * c", bottom: "max(b, d)" },
];

const TRIES = 60;
const LARGEST = 999;
/** Enough questions where the mistake shows, or there would be nothing to find. */
const LEAST_WRONG = 10;

/** Any table rule for the operation. Only its operation is used, because the mistake replaces the rule. */
const tableRuleFor = (op: Op) => RULE_NAMES.find((name) => TABLE_RULES[name].op === op) as RuleName;

/** Finds a class where the mistake gives a real fraction every time. Null if the rule never works. */
export function classFor(mistake: SecretMistake, nextSeed: () => number): NewClass | null {
  const ruleName = tableRuleFor(mistake.op);
  for (let tries = 0; tries < TRIES; tries++) {
    const classSeed = nextSeed();
    const { questions } = makeClassroom(classSeed, ruleName);
    const answers = questions.map((question) => applyRule(mistake, question));
    if (!answers.every((given) => given && given.n > 0 && given.n <= LARGEST && given.d <= LARGEST)) continue;
    const wrong = questions.filter((question, i) => {
      const given = answers[i];
      return given && !sameValue(given, rightAnswer(question));
    });
    if (wrong.length >= LEAST_WRONG) return { classSeed, ruleName, mistake };
  }
  return null;
}
