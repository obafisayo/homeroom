import { z } from "zod";
import { HttpError, readJson, respond, tooMany } from "@/server/http";
import { LIMITS } from "@/server/limits";
import { pinClasses } from "@/server/run";
import { currentVisitor } from "@/server/visitor";

const edit = z.strictObject({
  student: z.number().int().min(0).max(29),
  question: z.enum(["q9", "q10", "q11", "q12"]),
  answer: z.strictObject({ n: z.number().int().min(0).max(999), d: z.number().int().min(1).max(999) }),
});
const body = z.strictObject({
  classNumbers: z.array(z.number().int()).min(1).max(3),
  edits: z.array(edit).max(120).optional(),
});

export function POST(request: Request) {
  return respond(async () => {
    const visitor = await currentVisitor();
    if (!LIMITS.jobs.take(visitor.id)) throw tooMany();
    const read = body.safeParse(await readJson(request, 16_384));
    if (!read.success) throw new HttpError(400, "Choose one of the classes on the page.");
    const { classNumbers, edits } = read.data;
    if (edits && classNumbers.length !== 1) throw new HttpError(400, "Edit one class at a time.");
    return pinClasses(visitor, classNumbers, undefined, edits);
  });
}
