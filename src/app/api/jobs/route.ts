import { z } from "zod";
import { HttpError, readJson, respond, tooMany } from "@/server/http";
import { LIMITS } from "@/server/limits";
import { pinClasses } from "@/server/run";
import { currentVisitor } from "@/server/visitor";

const body = z.strictObject({
  classNumbers: z.array(z.number().int()).min(1).max(3),
});

export function POST(request: Request) {
  return respond(async () => {
    const visitor = await currentVisitor();
    if (!LIMITS.jobs.take(visitor.id)) throw tooMany();
    const read = body.safeParse(await readJson(request, 1024));
    if (!read.success) throw new HttpError(400, "Choose one of the classes on the page.");
    return pinClasses(visitor, read.data.classNumbers);
  });
}
