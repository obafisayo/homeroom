import { z } from "zod";
import { MAX_ASK } from "@/core/talk";
import { HttpError, readJson, respond, tooMany } from "@/server/http";
import { LIMITS } from "@/server/limits";
import { ask } from "@/server/talk";
import { currentVisitor } from "@/server/visitor";

const contractId = z.string().min(1).max(64);
const body = z.union([
  z.strictObject({ contractId, ready: z.number().int().min(0).max(20) }),
  z.strictObject({ contractId, text: z.string().trim().min(1).max(MAX_ASK) }),
]);

export function POST(request: Request) {
  return respond(async () => {
    const visitor = await currentVisitor();
    if (!LIMITS.asks.take(visitor.id)) throw tooMany();
    const read = body.safeParse(await readJson(request, 2048));
    if (!read.success) throw new HttpError(400, "Choose a question, or write one of up to 300 letters.");
    return ask(visitor, read.data);
  });
}
