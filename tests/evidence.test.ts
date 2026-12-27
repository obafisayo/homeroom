import { expect, test } from "vitest";
import { hiddenQuestions, makeClassroom } from "@/core/classroom";
import {
  judgeDiagnosis,
  measureCoverage,
  needsPractice,
  PASS_MARK,
} from "@/core/evidence";
import { type Question, RULE_NAMES, TABLE_RULES } from "@/core/questions";

const half: Question = { id: "q1", a: 1, b: 2, op: "+", c: 1, d: 3 };
const addBoth = TABLE_RULES.addBoth;
const row = (n: number, d: number) => ({ q1: { n, d } });

test("coverage counts only wrong answers", () => {
  // Two right, three wrong, and two of those three match top = a + c, bottom = b + d.
  const rows = [row(5, 6), row(10, 12), row(2, 5), row(4, 10), row(1, 6)];
  expect(measureCoverage(addBoth, [half], rows)).toEqual({
    wrong: 3,
    matched: 2,
    coverage: 2 / 3,
  });
});

test("the pass mark is 0.70, and exactly 0.70 passes", () => {
  expect(PASS_MARK).toBe(0.7);
  const rows = (good: number) =>
    Array.from({ length: 20 }, (_, i) => (i < good ? row(2, 5) : row(1, 6)));
  expect(judgeDiagnosis(addBoth, [half], rows(14)).verdict).toBe("PASSED");
  expect(judgeDiagnosis(addBoth, [half], rows(13)).verdict).toBe("FAILED");
});

test("fewer than 15 wrong answers is not enough evidence", () => {
  const rows = (count: number) =>
    Array.from({ length: count }, () => row(2, 5));
  expect(judgeDiagnosis(addBoth, [half], rows(14)).verdict).toBe(
    "NOT_ENOUGH_EVIDENCE",
  );
  expect(judgeDiagnosis(addBoth, [half], rows(15)).verdict).toBe("PASSED");
});

test("a rule with a bottom of 0 matches nothing and does not throw", () => {
  const rows = Array.from({ length: 20 }, () => row(2, 5));
  expect(
    judgeDiagnosis({ top: "a", bottom: "b - b" }, [half], rows),
  ).toMatchObject({ matched: 0, verdict: "FAILED" });
});

test.each(
  RULE_NAMES,
)("%s: over 100 seeds only the right rule passes on hidden questions", (name) => {
  for (let seed = 1; seed <= 100; seed++) {
    const { questions, students } = makeClassroom(seed, name);
    const rows = students.map((s) => s.answers);
    for (const guess of RULE_NAMES) {
      const { verdict } = judgeDiagnosis(
        TABLE_RULES[guess],
        hiddenQuestions(questions),
        rows,
      );
      expect(verdict, `seed ${seed}, guess ${guess}`).toBe(
        guess === name ? "PASSED" : "FAILED",
      );
    }
  }
});

test("the practice group needs 8 matching answers of 12", () => {
  const { questions } = makeClassroom(1, "addBoth");
  const answers = (matching: number) =>
    Object.fromEntries(
      questions.map((q, i) => [
        q.id,
        i < matching ? { n: q.a + q.c, d: q.b + q.d } : { n: 99, d: 1 },
      ]),
    );
  expect(needsPractice(addBoth, questions, answers(8))).toBe(true);
  expect(needsPractice(addBoth, questions, answers(7))).toBe(false);
});
