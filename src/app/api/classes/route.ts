import { z } from "zod";
import { ruleSchema } from "@/core/schemas";
import { HttpError, readJson, respond } from "@/server/http";
import { takeNewClass } from "@/server/limits";
import { needLive } from "@/server/live";
import { makeNewClass } from "@/server/new-class";
import { pinNewClass } from "@/server/run";
import { currentVisitor } from "@/server/visitor";

const body = z.strictObject({ op: z.enum(["+", "-", "*"]).nullable(), rule: ruleSchema.optional() });

/** Makes a class nobody has seen and pins it. Real AI works on it, so it has its own limits. */
export function POST(request: Request) {
  return respond(async () => {
    const visitor = await currentVisitor();
    const read = body.safeParse(await readJson(request, 1024));
    if (!read.success)
      throw new HttpError(
        400,
        "Use only a, b, c, d, whole numbers, + - \u00d7, brackets, max, min, lcm, gcd and abs.",
      );
    needLive();
    const made = makeNewClass(read.data);
    const full = takeNewClass(visitor.id);
    if (full) throw new HttpError(429, full);
    return pinNewClass(visitor, made);
  });
}
