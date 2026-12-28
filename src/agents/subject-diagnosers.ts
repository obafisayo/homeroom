import { z } from "zod";
import { PASS_MARK } from "../core/evidence";
import { type EndingRule, englishSchema, predictEnglish } from "../core/subjects/english";
import type { Predict } from "../core/subjects/lesson";
import { predictScience, scienceSchema } from "../core/subjects/science";
import type { Prompt } from "./llm";
import { englishPrompt } from "./prompts/english";
import { sciencePrompt } from "./prompts/science";
import { accept, askUntilGood, type Judgement, submit, type Tools } from "./work";

const questions = z.array(
  z.object({
    ask: z.string(),
    right: z.string(),
    wrong: z.array(z.object({ answer: z.string(), students: z.number() })),
  }),
);
type Questions = z.infer<typeof questions>;

/** The share of the wrong answers it was given that a rule explains. */
function explained(seen: Questions, predict: Predict): number {
  let [all, matched] = [0, 0];
  for (const { ask, right, wrong } of seen) {
    const predicted = predict({ id: "", ask, right });
    for (const { answer, students } of wrong) {
      all += students;
      if (answer === predicted) matched += students;
    }
  }
  return all === 0 ? 0 : matched / all;
}

/** Tests every idea on the answers the agent can see, and keeps the best one if it is good enough. */
function best<R extends { rule: unknown }>(
  ideas: unknown[],
  schema: z.ZodType<R>,
  score: (idea: R) => number,
): Judgement<R> {
  const read = ideas.flatMap((idea) => {
    const parsed = schema.safeParse(idea);
    return parsed.success ? [{ idea: parsed.data, share: score(parsed.data) }] : [];
  });
  read.sort((x, y) => y.share - x.share);
  if (read[0] && read[0].share >= PASS_MARK) return { good: read[0].idea };
  const tried = read.map(({ idea, share }) => ({ rule: idea.rule, share: Number(share.toFixed(2)) }));
  const why = tried.length ? `Best idea explained ${tried[0].share}` : "No idea was in the agreed format";
  return { fix: { tried }, why };
}

async function find<T, W extends { questions: Questions }, R>(
  tools: Tools,
  contractId: string,
  {
    shape,
    prompt,
    judge,
  }: { shape: z.ZodType<W>; prompt: Prompt<T>; judge: (draft: T, seen: Questions) => Judgement<R> },
): Promise<void> {
  const { deadline, work } = await accept(tools, contractId, shape);
  const found = await askUntilGood<T, R>(tools, {
    contractId,
    deadline,
    prompt,
    data: work,
    giveUp: "CANNOT_MEET_CHECKS",
    judge: (draft) => judge(draft, work.questions),
  });
  if (found) await submit(tools, contractId, found);
}

const scienceWork = z.object({
  topic: z.string(),
  a: z.string(),
  b: z.string(),
  wanted: z.string(),
  questions,
});
export const diagnoseScience = (tools: Tools, contractId: string) =>
  find(tools, contractId, {
    shape: scienceWork,
    prompt: sciencePrompt,
    judge: ({ candidates }, seen) => {
      const ideas = candidates.map(({ top, bottom, explanation }) => ({
        rule: { top, bottom },
        explanation,
      }));
      return best(ideas, scienceSchema, ({ rule }) => explained(seen, predictScience(rule)));
    },
  });

export const diagnoseEnglish = (tools: Tools, contractId: string) =>
  find(tools, contractId, {
    shape: z.object({ topic: z.string(), questions }),
    prompt: englishPrompt,
    judge: ({ candidates }, seen) =>
      best(candidates, englishSchema, ({ rule }) => explained(seen, predictEnglish(rule as EndingRule))),
  });
