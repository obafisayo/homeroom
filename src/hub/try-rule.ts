import { hiddenQuestions, makeClassroom, visibleQuestions } from "../core/classroom";
import { judgeDiagnosis, measureCoverage } from "../core/evidence";
import type { RuleName } from "../core/questions";
import type { Rule } from "../core/rule";
import { openLesson } from "../core/subjects";
import { coverage, judgeLesson, SEEN } from "../core/subjects/lesson";
import type { Hub } from "./db";
import { getJob } from "./jobs";
import { Refusal } from "./log";
import { TASK_FORMATS } from "./tasks";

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

/** The same for another subject. The class is rebuilt from its job, and nothing is saved or told to an agent. */
export function tryLessonRule(hub: Hub, jobId: string, rule: unknown) {
  const { task, classSeed } = getJob(hub, jobId);
  if (!task || task === "design" || task === "edit_image")
    throw new Refusal("BAD_STATE", "Only a class has a mistake to test");
  const read = TASK_FORMATS[task].shape.rule.safeParse(rule);
  if (!read.success) throw new Refusal("BAD_SHAPE", "That rule cannot be read");
  const { lesson, predict } = openLesson(task, classSeed);
  const seen = coverage(lesson, predict(read.data), 0, SEEN);
  const kept = judgeLesson(lesson, predict(read.data));
  return {
    seen: { matched: seen.matched, wrong: seen.wrong },
    kept: { matched: kept.matched, wrong: kept.wrong },
    verdict: kept.verdict,
  };
}
export type TriedLesson = ReturnType<typeof tryLessonRule>;
