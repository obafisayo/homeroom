import type { Answers } from "./classroom";
import { matches } from "./evidence";
import { type Fraction, sameValue } from "./fraction";
import { type Question, rightAnswer } from "./questions";
import type { Rule } from "./rule";

/** The furthest a top number can be from the right one and still look like a careless slip. */
export const SLIP_MAX = 3;

export type Leftover = {
  row: number;
  questionId: string;
  given: Fraction;
  right: Fraction;
  kind: "slip" | "unexplained";
};

/** Every wrong answer the rule does not predict, so none is hidden behind a headline number. */
export function leftovers(rule: Rule, questions: Question[], rows: Answers[]): Leftover[] {
  return rows.flatMap((answers, row) =>
    questions.flatMap((question) => {
      const given = answers[question.id];
      const right = rightAnswer(question);
      if (sameValue(given, right) || matches(rule, question, given)) return [];
      const slip = given.d === right.d && Math.abs(given.n - right.n) <= SLIP_MAX;
      return [{ row, questionId: question.id, given, right, kind: slip ? "slip" : "unexplained" } as const];
    }),
  );
}
