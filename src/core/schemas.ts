import { z } from "zod";
import type { PracticeQuestion } from "./items";
import type { Question } from "./questions";
import { isFormula, type Rule } from "./rule";

const formula = z
  .string()
  .max(60)
  .refine(isFormula, "Not a formula the rule parser accepts");

export const ruleSchema = z.object({
  top: formula,
  bottom: formula,
}) satisfies z.ZodType<Rule>;

// Bottoms of 0 are allowed here on purpose: items.ts rejects them with BAD_FRACTION.
const whole = z.number().int().min(0).max(10_000);

export const questionSchema = z.object({
  id: z.string().min(1).max(40),
  a: whole,
  b: whole,
  op: z.enum(["+", "-", "*"]),
  c: whole,
  d: whole,
}) satisfies z.ZodType<Question>;

export const practiceQuestionSchema = questionSchema.extend({
  story: z.string().min(1).max(600),
  options: z
    .array(z.object({ n: whole, d: whole, why: z.string().min(1).max(300) }))
    .length(4),
  answerIndex: z.number().int().min(0).max(3),
}) satisfies z.ZodType<PracticeQuestion>;
