import type { Answers } from "./classroom";
import { type Fraction, sameValue } from "./fraction";
import { type Op, type Question, rightAnswer, usableQuestions } from "./questions";
import { applyRule, type Rule } from "./rule";

export const PASS_MARK = 0.7;
export const MIN_WRONG_ANSWERS = 15;
export const GROUP_MIN_MATCHES = 8;

export type Coverage = { wrong: number; matched: number; coverage: number };
export type Verdict = "PASSED" | "FAILED" | "NOT_ENOUGH_EVIDENCE";

export function matches(rule: Rule, question: Question, given: Fraction): boolean {
  const predicted = applyRule(rule, question);
  return predicted !== null && sameValue(predicted, given);
}

/** Of the wrong answers to these questions, the share the rule predicts exactly. */
export function measureCoverage(rule: Rule, questions: Question[], rows: Answers[]): Coverage {
  let wrong = 0;
  let matched = 0;
  for (const question of questions) {
    const right = rightAnswer(question);
    for (const row of rows) {
      const given = row[question.id];
      if (sameValue(given, right)) continue;
      wrong++;
      if (matches(rule, question, given)) matched++;
    }
  }
  return { wrong, matched, coverage: wrong === 0 ? 0 : matched / wrong };
}

/** Settles a diagnosis. The hub calls this with the hidden questions only. */
export function judgeDiagnosis(
  rule: Rule,
  hidden: Question[],
  rows: Answers[],
): Coverage & { verdict: Verdict } {
  const result = measureCoverage(rule, hidden, rows);
  if (result.wrong < MIN_WRONG_ANSWERS) return { ...result, verdict: "NOT_ENOUGH_EVIDENCE" };
  return {
    ...result,
    verdict: result.coverage >= PASS_MARK ? "PASSED" : "FAILED",
  };
}

/** A student needs the practice if at least 8 of their 12 answers match the rule. */
export function needsPractice(rule: Rule, questions: Question[], answers: Answers): boolean {
  const count = questions.filter((q) => matches(rule, q, answers[q.id])).length;
  return count >= GROUP_MIN_MATCHES;
}

/** True if two rules give the same answer to every question the generator can make. Used by the eval only. */
export const sameEverywhere = (rule: Rule, other: Rule, op: Op): boolean =>
  usableQuestions(op).every((question) => {
    const given = applyRule(other, question);
    return given !== null && matches(rule, question, given);
  });
