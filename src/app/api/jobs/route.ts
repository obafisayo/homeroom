import { z } from "zod";
import { HttpError, readJson, respond, tooMany } from "@/server/http";
import { LIMITS } from "@/server/limits";
import { startJob } from "@/server/run";
import { currentVisitor } from "@/server/visitor";

const body = z.strictObject({
  classNumber: z.number().int(),
  requested: z.array(z.string().max(64)).max(5).optional(),
});

export function POST(request: Request) {
  return respond(async () => {
    const visitor = await currentVisitor();
    if (!LIMITS.jobs.take(visitor.id)) throw tooMany();
    const read = body.safeParse(await readJson(request, 1024));
    if (!read.success) throw new HttpError(400, "Choose one of the classes on the page.");
    return startJob(visitor, read.data.classNumber, undefined, read.data.requested);
  });
}
