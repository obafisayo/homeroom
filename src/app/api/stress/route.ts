import { z } from "zod";
import { TASK_SKILLS } from "@/core/schemas";
import { HttpError, readJson, respond, tooMany } from "@/server/http";
import { LIMITS } from "@/server/limits";
import { STRESS, stressTest } from "@/server/stress";
import { currentVisitor } from "@/server/visitor";

const body = z.strictObject({ name: z.enum(STRESS), skill: z.enum(TASK_SKILLS).optional() });

export function POST(request: Request) {
  return respond(async () => {
    const visitor = await currentVisitor();
    if (!LIMITS.control.take(visitor.id)) throw tooMany();
    const read = body.safeParse(await readJson(request, 1024));
    if (!read.success) throw new HttpError(400, "Choose one of the tests on the page.");
    return stressTest(visitor, read.data.name, read.data.skill);
  });
}
