import { describe, expect, test } from "vitest";
import { lowestTerms, sameValue } from "@/core/fraction";
import { type Op, type Question, type RuleName, rightAnswer, TABLE_RULES } from "@/core/questions";
import { applyRule, evaluateFormula, isFormula, showWorking, workingAsText } from "@/core/rule";
import { ruleSchema } from "@/core/schemas";

const q = (a: number, b: number, op: Op, c: number, d: number): Question => ({
  id: "q",
  a,
  b,
  op,
  c,
  d,
});

// The examples in PLAN.md section 4, as printed.
const examples: [RuleName, Question, [number, number], [number, number]][] = [
  ["addBoth", q(1, 2, "+", 1, 3), [5, 6], [2, 5]],
  ["biggerBottom", q(1, 4, "+", 1, 6), [5, 12], [2, 6]],
  ["lcdOnly", q(1, 4, "+", 1, 6), [5, 12], [2, 12]],
  ["subBoth", q(3, 4, "-", 1, 3), [5, 12], [2, 1]],
  ["crossMultiply", q(2, 3, "*", 4, 5), [8, 15], [10, 12]],
];

test.each(examples)("%s matches the example in the plan", (name, question, right, faulty) => {
  expect(rightAnswer(question)).toEqual({ n: right[0], d: right[1] });
  expect(applyRule(TABLE_RULES[name], question)).toEqual({
    n: faulty[0],
    d: faulty[1],
  });
});

describe("formula parser", () => {
  const vars = { a: 1, b: 2, c: 3, d: 4 };

  test.each([
    "process.exit()",
    "a + ",
    "constructor",
    "a / b",
    "max(a)",
    "a**b",
    `${"a + ".repeat(19)}1000`,
    "",
    "(a",
    "a b",
    "A + c",
    "abs(a, b)",
    "max",
    "toString",
  ])("rejects %j", (source) => {
    expect(() => evaluateFormula(source, vars)).toThrow();
    expect(isFormula(source)).toBe(false);
    expect(ruleSchema.safeParse({ top: source, bottom: "b" }).success).toBe(false);
  });

  test.each([
    ["a + b * c", 7],
    ["(a + b) * c", 9],
    ["d - b - a", 1],
    ["abs(a - d)", 3],
    ["max(a, min(c, d))", 3],
    ["lcm(d, 6)", 12],
    ["gcd(d, 6)", 2],
  ])("%s = %i", (source, expected) => {
    expect(evaluateFormula(source, vars)).toBe(expected);
  });

  test("only the length limit rejects an otherwise valid formula", () => {
    expect(isFormula(`${"a + ".repeat(14)}1000`)).toBe(true); // 60 characters
    expect(isFormula(`${"a + ".repeat(14)}10000`)).toBe(false); // 61
  });

  test("a bottom of 0 or less, or a huge result, is no answer rather than a crash", () => {
    const question = q(1, 4, "-", 1, 4);
    expect(applyRule({ top: "a", bottom: "b - d" }, question)).toBeNull();
    expect(applyRule({ top: "a", bottom: "a - d" }, question)).toBeNull();
    expect(applyRule({ top: "9999999999999999 * b", bottom: "d" }, question)).toBeNull();
  });
});

test("fractions compare by exact value", () => {
  expect(sameValue({ n: 2, d: 6 }, { n: 1, d: 3 })).toBe(true);
  expect(sameValue({ n: 33, d: 100 }, { n: 1, d: 3 })).toBe(false);
  expect(sameValue({ n: 0, d: 0 }, { n: 1, d: 3 })).toBe(false);
  expect(lowestTerms({ n: 6, d: 8 })).toEqual({ n: 3, d: 4 });
});

test("the working behind a mistake is written by code from the rule", () => {
  const half = q(1, 2, "+", 1, 3);
  const text = (name: RuleName, question: Question) => {
    const working = showWorking(TABLE_RULES[name], question);
    return working && workingAsText(working);
  };
  expect(text("addBoth", half)).toBe("(1 + 1) / (2 + 3) = 2/5");
  expect(text("biggerBottom", q(1, 4, "+", 1, 6))).toBe("(1 + 1) / (max(4, 6)) = 2/6");
  expect(showWorking({ top: "a", bottom: "b - 2" }, half)).toBeNull();
});
