import { z } from "zod";
import type { PracticeQuestion } from "./items";
import type { Question } from "./questions";
import { isFormula, type Rule } from "./rule";

/** Work one specialist does alone, judged by code. */
export const TASK_SKILLS = [
  "maths",
  "design_class",
  "photo_class",
  "science",
  "english",
  "design",
  "edit_image",
] as const;
export type TaskSkill = (typeof TASK_SKILLS)[number];
export const skillSchema = z.enum(["diagnose", "write_practice", "check_practice", ...TASK_SKILLS]);
export type Skill = z.infer<typeof skillSchema>;

const formula = z.string().max(60).refine(isFormula, "Not a formula the rule parser accepts");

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
  options: z.array(z.object({ n: whole, d: whole, why: z.string().min(1).max(300) })).length(4),
  answerIndex: z.number().int().min(0).max(3),
}) satisfies z.ZodType<PracticeQuestion>;

// What each kind of worker submits.
export const diagnosisSchema = z.strictObject({
  rule: ruleSchema,
  explanation: z.string().min(1).max(600),
});
export type Diagnosis = z.infer<typeof diagnosisSchema>;

// The count is not fixed here, because items.ts reports WRONG_COUNT.
export const practiceSchema = z.strictObject({
  questions: z.array(practiceQuestionSchema).max(20),
});

export const readingsSchema = z.strictObject({
  readings: z
    .array(
      z.strictObject({
        storyId: z.string().max(40),
        sum: questionSchema.omit({ id: true }).nullable(),
      }),
    )
    .max(20),
});
export type Readings = z.infer<typeof readingsSchema>["readings"];
