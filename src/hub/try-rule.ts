import { hiddenQuestions, makeClassroom, visibleQuestions } from "../core/classroom";
import { judgeDiagnosis, measureCoverage } from "../core/evidence";
import type { RuleName } from "../core/questions";
import type { Rule } from "../core/rule";

/** The teacher's own idea of the mistake, judged by the same code as an agent's. For the teacher only. */
export function tryRule(classSeed: number, ruleName: RuleName, rule: Rule, mistake: Rule | null = null) {
  const { questions, students } = makeClassroom(classSeed, ruleName, mistake);
  const rows = students.map((student) => student.answers);
  const { matched, wrong } = measureCoverage(rule, visibleQuestions(questions), rows);
  const hidden = judgeDiagnosis(rule, hiddenQuestions(questions), rows);
  return {
    rule,
    seen: { matched, wrong },
    kept: { matched: hidden.matched, wrong: hidden.wrong },
    verdict: hidden.verdict,
  };
}
export type TriedRule = ReturnType<typeof tryRule>;
