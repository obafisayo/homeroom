import { expect, test } from "vitest";
import { checkPractice, type PracticeQuestion } from "@/core/items";
import { rightAnswer, TABLE_RULES } from "@/core/questions";
import { practiceQuestionSchema } from "@/core/schemas";

const rule = TABLE_RULES.addBoth;

function good(
  id: string,
  a: number,
  b: number,
  c: number,
  d: number,
): PracticeQuestion {
  const base = { id, a, b, op: "+" as const, c, d };
  const right = rightAnswer(base);
  return {
    ...base,
    story: `Mia ran ${a}/${b} of a mile, then ${c}/${d} of a mile. How far did she run in total?`,
    options: [
      { n: a + c, d: b + d, why: "You added the bottoms." },
      { ...right, why: "Correct." },
      { n: right.n + 1, d: right.d, why: "Check the top again." },
      { n: right.n + 2, d: right.d, why: "Check the top again." },
    ],
    answerIndex: 1,
  };
}

const set = () => [
  good("p1", 1, 2, 1, 3),
  good("p2", 1, 4, 1, 6),
  good("p3", 2, 3, 1, 5),
  good("p4", 1, 2, 2, 5),
  good("p5", 3, 4, 1, 3),
  good("p6", 1, 6, 3, 8),
];

/** Breaks the first question and returns the reason codes. */
function codesAfter(change: (first: PracticeQuestion) => void): string[] {
  const items = set();
  change(items[0]);
  return checkPractice(items, rule, "+", []).map((p) => p.code);
}

test("a good set has no problems and fits the schema", () => {
  expect(checkPractice(set(), rule, "+", [])).toEqual([]);
  for (const item of set())
    expect(practiceQuestionSchema.safeParse(item).success).toBe(true);
});

test("WRONG_ANSWER: the marked option is not right", () => {
  expect(
    codesAfter((q) => {
      q.answerIndex = 0;
    }),
  ).toEqual(["WRONG_ANSWER"]);
});

test("RULE_NOT_TRAPPED: no option equals the faulty answer", () => {
  expect(
    codesAfter((q) => {
      q.options[0].n = 3;
    }),
  ).toEqual(["RULE_NOT_TRAPPED"]);
});

test("DUPLICATE_OPTIONS: 4/10 is the same value as 2/5", () => {
  expect(
    codesAfter((q) => {
      q.options[2] = { n: 4, d: 10, why: "x" };
    }),
  ).toEqual(["DUPLICATE_OPTIONS"]);
});

test("ANSWER_MATCHES_RULE: the mistake gives the right answer", () => {
  const items = set();
  const rightRule = { top: "a * d + c * b", bottom: "b * d" };
  expect(checkPractice(items, rightRule, "+", []).map((p) => p.code)).toEqual(
    Array(6).fill("ANSWER_MATCHES_RULE"),
  );
});

test.each([
  ["one is missing", "Mia ran 1/2 of a mile, then some more."],
  ["there is an extra", "Mia ran 1/2, then 1/3, then 1/4 of a mile."],
  ["one is a mixed number", "Mia ran 2 1/2 miles, then 1/3 of a mile."],
])("STORY_MISSING_NUMBERS: %s", (_, story) => {
  expect(
    codesAfter((q) => {
      q.story = story;
    }),
  ).toEqual(["STORY_MISSING_NUMBERS"]);
});

test("a story may use characters such as ½ and repeat a fraction", () => {
  expect(
    codesAfter((q) => {
      q.story = "Mia ran ½ of a mile, then ⅓. After the ½ she rested.";
    }),
  ).toEqual([]);
});

test.each([0, 101])("BAD_FRACTION: a bottom of %i", (bottom) => {
  expect(
    codesAfter((q) => {
      q.options[2].d = bottom;
    }),
  ).toEqual(["BAD_FRACTION"]);
  expect(
    codesAfter((q) => {
      q.b = bottom;
    }),
  ).toEqual(["BAD_FRACTION"]);
});

test("WRONG_COUNT: not exactly 6 questions", () => {
  expect(checkPractice(set().slice(1), rule, "+", [])).toEqual([
    { code: "WRONG_COUNT", questionId: null },
  ]);
});

test("WRONG_OPERATION: a subtraction question in an addition class", () => {
  expect(
    codesAfter((q) => {
      q.op = "-";
    }),
  ).toEqual(["WRONG_OPERATION"]);
});

test("REPEATED_QUESTION: same sum twice, swapped, or copied from the quiz", () => {
  const twice = set();
  twice[5] = good("p6", 1, 3, 1, 2);
  expect(checkPractice(twice, rule, "+", [])).toEqual([
    { code: "REPEATED_QUESTION", questionId: "p6" },
  ]);
  const quiz = [{ id: "q1", a: 1, b: 2, op: "+" as const, c: 1, d: 3 }];
  expect(checkPractice(set(), rule, "+", quiz)).toEqual([
    { code: "REPEATED_QUESTION", questionId: "p1" },
  ]);
});
