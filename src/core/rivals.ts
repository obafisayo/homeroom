import type { Answers } from "./classroom";
import { PASS_MARK, sameEverywhere } from "./evidence";
import { type Fraction, sameValue } from "./fraction";
import { everySum, type Op, type Question, rightAnswer } from "./questions";
import { applyRule, type Rule } from "./rule";

const TOPS = [
  ...["a + c", "abs(a - c)", "a * c", "a * d", "b * c"],
  ...["a * d + b * c", "abs(a * d - b * c)", "max(a, c)", "min(a, c)"],
];
const BOTTOMS = [
  ...["b + d", "abs(b - d)", "b * d", "lcm(b, d)", "gcd(b, d)"],
  ...["max(b, d)", "min(b, d)", "a * d", "b * c"],
];

/** The simple formulas a passed rule is compared with. */
export const SIMPLE_RULES: Rule[] = TOPS.flatMap((top) => BOTTOMS.map((bottom) => ({ top, bottom })));

/** How many wrong answers a rule predicts. Works each prediction out once per question, so it is quick. */
function countMatches(rule: Rule, questions: Question[], rows: Answers[]) {
  let wrong = 0;
  let matched = 0;
  for (const question of questions) {
    const right = rightAnswer(question);
    const predicted = applyRule(rule, question);
    for (const row of rows) {
      const given = row[question.id];
      if (sameValue(given, right)) continue;
      wrong++;
      if (predicted && sameValue(predicted, given)) matched++;
    }
  }
  return { wrong, matched };
}

/**
 * The best other formula that would also have passed the hidden test, or null.
 * It is only reported to the teacher. It never changes the verdict.
 */
export function findRival(rule: Rule, op: Op, questions: Question[], hidden: Question[], rows: Answers[]) {
  const passes = (other: Rule) => {
    const { wrong, matched } = countMatches(other, hidden, rows);
    return wrong > 0 && matched / wrong >= PASS_MARK;
  };
  const rivals = SIMPLE_RULES.filter(passes)
    .filter((other) => !sameEverywhere(rule, other, op))
    .map((other) => ({ rule: other, ...countMatches(other, questions, rows) }))
    .sort((x, y) => y.matched - x.matched);
  return rivals[0] ?? null;
}

export type TieBreaker = {
  question: Question;
  right: Fraction;
  answers: [Fraction, Fraction];
  /** "value": the answers are different amounts. "form": the same amount, written differently. */
  differs: "value" | "form";
};

/** The smallest sum that shows which of two rules a student follows, or null if none can. */
export function tieBreaker(first: Rule, second: Rule, op: Op): TieBreaker | null {
  const size = ({ a, b, c, d }: Question) => (b + d) * 100 + a + c;
  let byForm: TieBreaker | null = null;
  for (const question of everySum(op).sort((x, y) => size(x) - size(y))) {
    const right = rightAnswer(question);
    const one = applyRule(first, question);
    const two = applyRule(second, question);
    // An answer that is also right would hide the mistake.
    if (!one || !two || sameValue(one, right) || sameValue(two, right)) continue;
    const answers: [Fraction, Fraction] = [one, two];
    if (!sameValue(one, two)) return { question, right, answers, differs: "value" };
    if (one.d !== two.d) byForm ??= { question, right, answers, differs: "form" };
  }
  return byForm;
}
