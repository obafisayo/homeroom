import { z } from "zod";
import { type Coverage, measureCoverage, PASS_MARK } from "../core/evidence";
import { type Fraction, sameValue } from "../core/fraction";
import { type Question, rightAnswer } from "../core/questions";
import { applyRule, type Rule } from "../core/rule";
import { type Diagnosis, diagnosisSchema, questionSchema, type Skill } from "../core/schemas";
import { diagnoserPrompt } from "./prompts/diagnoser";
import { accept, askUntilGood, decline, submit, type Tools } from "./work";

const fraction = z.object({ n: z.number(), d: z.number() });
const row = z.object({ label: z.string(), answers: z.record(z.string(), fraction) });
const dataShape = z.object({
  tier: z.enum(["rows", "totals"]),
  questions: z.array(questionSchema),
  rows: z.array(row).optional(),
});
type Row = z.infer<typeof row>;

const show = ({ n, d }: Fraction) => `${n}/${d}`;

/** Counts each wrong answer to each question. The AI gets these counts and no student labels. */
export function groupWrongAnswers(questions: Question[], rows: Row[]) {
  return questions.map((q) => {
    const right = rightAnswer(q);
    const counts = new Map<string, number>();
    for (const { answers } of rows) {
      const given = answers[q.id];
      if (!sameValue(given, right)) counts.set(show(given), (counts.get(show(given)) ?? 0) + 1);
    }
    const wrong = [...counts].map(([answer, students]) => ({ answer, students }));
    wrong.sort((x, y) => y.students - x.students || (x.answer < y.answer ? -1 : 1));
    return { question: `${q.a}/${q.b} ${q.op} ${q.c}/${q.d}`, right: show(right), wrong };
  });
}

const SIZES = [1, 2, 3, 4, 5, 6];

/** How many small questions the rule gives a sensible answer to. Settles a tie between two rules. */
export function reach(rule: Rule, op: Question["op"]): number {
  const all = SIZES.flatMap((a) =>
    SIZES.flatMap((b) => SIZES.flatMap((c) => SIZES.map((d) => ({ a, b, c, d })))),
  );
  return all.filter((q) => (applyRule(rule, { id: "", op, ...q })?.n ?? -1) >= 0).length;
}

export async function diagnose(tools: Tools, contractId: string): Promise<void> {
  const { deadline, work } = await accept(tools, contractId, z.object({ op: questionSchema.shape.op }));
  const { questions, rows } = await tools.client.request("GET_DATA", { contractId }, dataShape);
  if (!rows) {
    tools.say("Trust is too low to see individual answers, and totals alone cannot show a rule");
    return decline(tools, contractId, "NO_RULE_FOUND");
  }
  tools.say(`Sees ${rows.length} students with no names, and ${questions.length} questions`);

  const answers = rows.map((r) => r.answers);
  const tried: unknown[] = [];
  const best = await askUntilGood(tools, {
    contractId,
    deadline,
    prompt: diagnoserPrompt,
    data: { questions: groupWrongAnswers(questions, rows) },
    giveUp: "NO_RULE_FOUND",
    judge: ({ candidates }) => {
      let top: { diagnosis: Diagnosis; score: Coverage } | null = null;
      for (const { top: over, bottom, explanation } of candidates.slice(0, 3)) {
        const rule = { top: over, bottom };
        const read = diagnosisSchema.safeParse({ rule, explanation: explanation.slice(0, 600) });
        if (!read.success) {
          tried.push({ ...rule, problem: "Not a formula the rule parser accepts" });
          continue;
        }
        const score = measureCoverage(read.data.rule, questions, answers);
        const explained = `${score.matched} of ${score.wrong} wrong answers`;
        tools.say(`Tested top = ${over}, bottom = ${bottom}: explains ${explained}`);
        tried.push({ ...rule, explained });
        const wider = () => reach(rule, work.op) > reach(top?.diagnosis.rule ?? rule, work.op);
        const lead = score.matched - (top?.score.matched ?? -1);
        if (lead > 0 || (lead === 0 && wider())) top = { diagnosis: read.data, score };
      }
      return top && top.score.coverage >= PASS_MARK
        ? { good: top.diagnosis }
        : { fix: [...tried], why: "no rule explains 70% of the wrong answers" };
    },
  });
  if (best) await submit(tools, contractId, best);
}

const found = z.object({ ranked: z.array(z.object({ agentId: z.string(), displayName: z.string() })) });

/** Hires the top agent for the job. Returns false when nobody is left to ask. */
export async function hire({ client, say }: Tools, leadId: string, skill: Skill): Promise<boolean> {
  const { ranked } = await client.request("DISCOVER", { contractId: leadId, skill }, found);
  const [best] = ranked;
  if (!best) {
    say(`Found nobody for ${skill}`);
    return false;
  }
  const offer = { contractId: leadId, skill, workerId: best.agentId };
  await client.request("OFFER", offer, z.object({ contractId: z.string() }));
  say(`Hired ${best.displayName}, first of ${ranked.length} for ${skill}`);
  return true;
}
