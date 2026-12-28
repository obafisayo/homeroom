import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { hiddenQuestions, makeClassroom, visibleQuestions } from "@/core/classroom";
import { judgeDiagnosis } from "@/core/evidence";
import { RULE_NAMES, sameSum, sharesFactor, TABLE_RULES } from "@/core/questions";
import { nearMissLuck } from "@/eval/fair";

test.each(RULE_NAMES)("%s: version 2 classes hold 2 or more shared factors in each part", (ruleName) => {
  for (let seed = 1000; seed < 1040; seed++) {
    const { questions, students } = makeClassroom(seed, ruleName);
    expect(questions.map((q) => q.id)).toEqual(Array.from({ length: 12 }, (_, i) => `q${i + 1}`));
    expect(visibleQuestions(questions).filter(sharesFactor).length).toBeGreaterThanOrEqual(2);
    expect(hiddenQuestions(questions).filter(sharesFactor).length).toBeGreaterThanOrEqual(2);
    for (const [i, q] of questions.entries())
      expect(questions.slice(i + 1).some((other) => sameSum(q, other))).toBe(false);
    const rows = students.map((s) => s.answers);
    expect(judgeDiagnosis(TABLE_RULES[ruleName], hiddenQuestions(questions), rows).verdict).toBe("PASSED");
  }
});

test("version 1 classes have not changed", () => {
  const all = RULE_NAMES.flatMap((name) => [1, 2, 3, 4, 5, 108].map((seed) => makeClassroom(seed, name)));
  const hash = createHash("sha256").update(JSON.stringify(all)).digest("hex");
  expect(hash).toBe("f4f46e6c44b7830f5568f2bed1e9386eb103af4aaed5965fdb1e60f7814fc654");
});

test("the near miss passes less often by luck", () => {
  const { classes, before, after } = nearMissLuck(60);
  expect(before).toBeGreaterThan(classes / 4);
  expect(after).toBeLessThan(before / 4);
});
