import { z } from "zod";
import { Refusal } from "@/hub/log";
import { pickTaste } from "@/hub/tasks";
import { HttpError, readJson, respond, tooMany } from "@/server/http";
import { LIMITS } from "@/server/limits";
import { currentVisitor } from "@/server/visitor";

const body = z.strictObject({ jobId: z.string().min(1).max(64), look: z.number().int().min(0).max(1) });

/** The teacher picks the poster they like better. It changes nobody's trust. */
export function POST(request: Request) {
  return respond(async () => {
    const visitor = await currentVisitor();
    if (!LIMITS.control.take(visitor.id)) throw tooMany();
    const read = body.safeParse(await readJson(request, 256));
    if (!read.success) throw new HttpError(400, "Pick one of the two posters.");
    try {
      pickTaste(visitor.hub, read.data.jobId, read.data.look);
    } catch (error) {
      if (error instanceof Refusal) throw new HttpError(409, `${error.message}.`);
      throw error;
    }
    return { ok: true };
  });
}
