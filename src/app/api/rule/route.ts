import { z } from "zod";
import { RECORDED_CLASSES } from "@/agents/team";
import { ruleSchema } from "@/core/schemas";
import { newClassNumbered } from "@/hub/jobs";
import { tryRule } from "@/hub/try-rule";
import { HttpError, readJson, respond, tooMany } from "@/server/http";
import { LIMITS } from "@/server/limits";
import { currentVisitor } from "@/server/visitor";

const body = z.strictObject({ classNumber: z.number().int(), rule: ruleSchema });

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
    const choice = RECORDED_CLASSES.find((c) => c.classSeed === read.data.classNumber);
    if (choice) return tryRule(choice.classSeed, choice.ruleName, read.data.rule);
    const made = newClassNumbered(visitor.hub, read.data.classNumber);
    if (!made) throw new HttpError(404, "There is no such class.");
    return tryRule(made.classSeed, made.ruleName, read.data.rule, made.mistake);
  });
}
