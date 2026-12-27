import { expect, test } from "vitest";
import {
  hiddenQuestions,
  makeClassroom,
  visibleQuestions,
} from "@/core/classroom";
import { gcd, sameValue } from "@/core/fraction";
import {
  RULE_NAMES,
  rightAnswer,
  sameSum,
  TABLE_RULES,
} from "@/core/questions";
import { applyRule } from "@/core/rule";

test("the same seed gives an identical class, and another seed does not", () => {
  expect(makeClassroom(7, "addBoth")).toEqual(makeClassroom(7, "addBoth"));
  expect(makeClassroom(8, "addBoth")).not.toEqual(makeClassroom(7, "addBoth"));
});

test("a class has 30 differently named students and 12 questions, split 8 and 4", () => {
  const { students, questions } = makeClassroom(1, "subBoth");
  expect(new Set(students.map((s) => s.realName)).size).toBe(30);
  expect(students.filter((s) => s.followsRule)).toHaveLength(18);
  expect(visibleQuestions(questions).map((q) => q.id)).toEqual([
    "q1",
    "q2",
    "q3",
    "q4",
    "q5",
    "q6",
    "q7",
    "q8",
  ]);
  expect(hiddenQuestions(questions).map((q) => q.id)).toEqual([
    "q9",
    "q10",
    "q11",
    "q12",
  ]);
});

test.each(
  RULE_NAMES,
)("%s: every question follows the generator rules on 100 seeds", (name) => {
  const { op } = TABLE_RULES[name];
  const rivals = RULE_NAMES.filter((other) => TABLE_RULES[other].op === op);
  for (let seed = 1; seed <= 100; seed++) {
    const { questions } = makeClassroom(seed, name);
    expect(questions).toHaveLength(12);
    questions.forEach((q, i) => {
      expect(q.op).toBe(op);
      for (const [n, d] of [
        [q.a, q.b],
        [q.c, q.d],
      ]) {
        expect(n > 0 && n < d && d >= 2 && d <= 12 && gcd(n, d) === 1).toBe(
          true,
        );
      }
      expect(q.b).not.toBe(q.d);
      expect(rightAnswer(q).n).toBeGreaterThan(0);
      const answers = [
        rightAnswer(q),
        ...rivals.map((r) => applyRule(TABLE_RULES[r], q)),
      ];
      answers.forEach((x, j) => {
        expect(x && x.n > 0 && x.d > 0).toBe(true);
        for (const y of answers.slice(j + 1))
          expect(x && y && sameValue(x, y)).toBe(false);
      });
      expect(questions.slice(i + 1).some((other) => sameSum(q, other))).toBe(
        false,
      );
    });
  }
});
