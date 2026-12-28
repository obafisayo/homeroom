import { expect, test } from "vitest";
import { hiddenQuestions, makeClassroom } from "@/core/classroom";
import { measureCoverage } from "@/core/evidence";
import { gcd, sameValue } from "@/core/fraction";
import { leftovers } from "@/core/leftovers";
import { RULE_NAMES, type RuleName, rightAnswer, TABLE_RULES } from "@/core/questions";
import { findRival, tieBreaker } from "@/core/rivals";

const product = { top: "a + c", bottom: "b * d" };
const answersOf = (seed: number, ruleName: RuleName) => {
  const { questions, students } = makeClassroom(seed, ruleName);
  return { questions, rows: students.map((s) => s.answers) };
};
const rivalOf = (seed: number, ruleName: RuleName, rule = TABLE_RULES[ruleName] as typeof product) => {
  const { questions, rows } = answersOf(seed, ruleName);
  return findRival(rule, TABLE_RULES[ruleName].op, questions, hiddenQuestions(questions), rows);
};

test("the tie-breaker for lcm and b * d is a sum whose bottoms share a factor", () => {
  const found = tieBreaker(TABLE_RULES.lcdOnly, product, "+");
  expect(found?.question).toMatchObject({ a: 1, b: 2, c: 1, d: 4 });
  expect(found?.answers).toEqual([
    { n: 2, d: 4 },
    { n: 2, d: 8 },
  ]);
  if (!found) throw new Error("No tie-breaker");
  expect(gcd(found.question.b, found.question.d)).toBeGreaterThan(1);
  for (const answer of found.answers) expect(sameValue(answer, rightAnswer(found.question))).toBe(false);
  expect(found.differs).toBe("value");
});

test("rules that are always equal in value are told apart by how the answer is written", () => {
  const doubled = { top: "2 * (a + c)", bottom: "2 * (b + d)" };
  expect(tieBreaker(TABLE_RULES.addBoth, doubled, "+")?.differs).toBe("form");
});

test("the same rule twice has no tie-breaker", () => {
  expect(tieBreaker(TABLE_RULES.addBoth, TABLE_RULES.addBoth, "+")).toBeNull();
});

test("a rival is reported for classes 3 and 108, and not for class 1", () => {
  expect(rivalOf(1, "addBoth")).toBeNull();
  expect(rivalOf(3, "lcdOnly")).toMatchObject({ rule: product, matched: 169, wrong: 223 });
  // If the near miss is the one that passed, the true rule is the rival, and it fits better.
  expect(rivalOf(3, "lcdOnly", product)).toMatchObject({ rule: { bottom: "lcm(b, d)" }, matched: 186 });
  // In class 108 nothing the students wrote can separate the two.
  expect(rivalOf(108, "lcdOnly")).toMatchObject({ rule: product, matched: 190, wrong: 223 });
  expect(rivalOf(108, "lcdOnly", product)).toMatchObject({ matched: 190, wrong: 223 });
});

test.each(RULE_NAMES)("%s: every wrong answer is predicted, a slip or unexplained, once", (ruleName) => {
  for (let seed = 1; seed <= 20; seed++) {
    const { questions, rows } = answersOf(seed, ruleName);
    const { wrong, matched } = measureCoverage(TABLE_RULES[ruleName], questions, rows);
    const left = leftovers(TABLE_RULES[ruleName], questions, rows);
    expect(left.length).toBe(wrong - matched);
    // The made-up classes hold one mistake and slips, so nothing else should be found.
    expect(left.every((item) => item.kind === "slip")).toBe(true);
  }
});

test("an answer that is neither the mistake nor close to right is unexplained", () => {
  const question = { id: "q1", a: 1, b: 2, op: "+" as const, c: 1, d: 3 };
  const kinds = [
    { n: 5, d: 6 },
    { n: 2, d: 5 },
    { n: 8, d: 6 },
    { n: 9, d: 6 },
    { n: 1, d: 6 },
    { n: 1, d: 3 },
  ].map((q1) => leftovers(TABLE_RULES.addBoth, [question], [{ q1 }])[0]?.kind);
  expect(kinds).toEqual([undefined, undefined, "slip", "unexplained", "unexplained", "unexplained"]);
});
