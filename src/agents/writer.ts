import { z } from "zod";
import { checkPractice, type PracticeQuestion } from "../core/items";
import { type Question, rightAnswer } from "../core/questions";
import { applyRule, type Rule } from "../core/rule";
import { practiceSchema, questionSchema, ruleSchema } from "../core/schemas";
import { writerPrompt } from "./prompts/writer";
import { accept, askUntilGood, type Judgement, submit, type Tools } from "./work";

const workShape = z.object({
  op: z.enum(["+", "-", "*"]),
  rule: ruleSchema,
  explanation: z.string(),
  quiz: z.array(questionSchema),
});
type Work = z.infer<typeof workShape>;
type Draft = z.infer<typeof writerPrompt.schema>;

/** Says what is wrong with each question, and works out the values the AI got wrong. */
function notes(questions: PracticeQuestion[], rule: Rule, { op, quiz }: Work) {
  const problems = checkPractice(questions, rule, op, quiz);
  const forQuestion = (id: string | null) => problems.filter((p) => p.questionId === id).map((p) => p.code);
  const bad = questions.flatMap((q, index) => {
    const codes = forQuestion(q.id);
    if (codes.length === 0) return [];
    if (codes.includes("BAD_FRACTION")) return [{ question: index + 1, problems: codes }];
    const right = rightAnswer(q);
    const faulty = applyRule(rule, q);
    return [
      {
        question: index + 1,
        problems: codes,
        rightAnswer: `${right.n}/${right.d}`,
        faultyAnswer: faulty ? `${faulty.n}/${faulty.d}` : "none, choose other numbers",
      },
    ];
  });
  return { problems, note: { wholeSet: forQuestion(null), questions: bad } };
}

/** The same checks the hub runs, so bad work is fixed before it can cost trust. */
export function judgePractice(draft: Draft, work: Work): Judgement<{ questions: PracticeQuestion[] }> {
  // Code numbers the questions. The AI's notes to itself are dropped.
  const numbered = draft.questions.map(({ working: _, ...q }, index) => ({ ...q, id: `p${index + 1}` }));
  const read = practiceSchema.safeParse({ questions: numbered });
  if (!read.success) {
    const where = read.error.issues.slice(0, 6).map((i) => `${i.path.join(".")}: ${i.message}`);
    return { fix: { lastSet: numbered, badFormat: where }, why: where.join("; ") };
  }
  const { problems, note } = notes(read.data.questions, work.rule, work);
  if (problems.length === 0) return { good: read.data };
  const why = problems.map((p) => `${p.questionId ?? "set"} ${p.code}`).join(", ");
  return { fix: { ...note, lastSet: numbered }, why };
}

const sums = (quiz: Question[]) => quiz.map((q) => `${q.a}/${q.b} ${q.op} ${q.c}/${q.d}`);

export async function writePractice(tools: Tools, contractId: string): Promise<void> {
  const { deadline, work } = await accept(tools, contractId, workShape);
  const { op, rule, explanation, quiz } = work;
  const practice = await askUntilGood(tools, {
    contractId,
    deadline,
    prompt: writerPrompt,
    data: { op, rule, explanation, quiz: sums(quiz) },
    giveUp: "CANNOT_MEET_CHECKS",
    judge: (draft) => judgePractice(draft, work),
  });
  if (practice) await submit(tools, contractId, practice);
}
