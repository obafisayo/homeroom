import { z } from "zod";
import { RECORDED_CLASSES } from "@/agents/team";
import { ruleSchema } from "@/core/schemas";
import { newClassNumbered } from "@/hub/jobs";
import { Refusal } from "@/hub/log";
import { tryLessonRule, tryRule } from "@/hub/try-rule";
import { HttpError, readJson, respond, tooMany } from "@/server/http";
import { LIMITS } from "@/server/limits";
import { currentVisitor } from "@/server/visitor";

const body = z.union([
  z.strictObject({ classNumber: z.number().int(), rule: ruleSchema }),
  // The hub reads this rule with the subject's own format.
  z.strictObject({ jobId: z.string().min(1).max(64), rule: z.unknown() }),
]);

export function POST(request: Request) {
  return respond(async () => {
    const visitor = await currentVisitor();
    if (!LIMITS.control.take(visitor.id)) throw tooMany();
    const read = body.safeParse(await readJson(request, 1024));
    if (!read.success)
      throw new HttpError(
        400,
        "Use only a, b, c, d, whole numbers, + - \u00d7, brackets, max, min, lcm, gcd and abs.",
      );
    if ("jobId" in read.data) {
      try {
        return tryLessonRule(visitor.hub, read.data.jobId, read.data.rule);
      } catch (error) {
        if (error instanceof Refusal) throw new HttpError(400, `${error.message}.`);
        throw error;
      }
    }
    const { classNumber, rule } = read.data;
    const choice = RECORDED_CLASSES.find((c) => c.classSeed === classNumber);
    if (choice) return tryRule(choice.classSeed, choice.ruleName, rule);
    const made = newClassNumbered(visitor.hub, classNumber);
    if (!made) throw new HttpError(404, "There is no such class.");
    return tryRule(made.classSeed, made.ruleName, rule, made.mistake);
  });
}
