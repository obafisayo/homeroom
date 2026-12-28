import { z } from "zod";
import { HttpError, readJson, respond, tooMany } from "@/server/http";
import { LIMITS } from "@/server/limits";
import { inviteGuest } from "@/server/talk";
import { currentVisitor } from "@/server/visitor";

const body = z.strictObject({ name: z.string().max(40) });

export function POST(request: Request) {
  return respond(async () => {
    const visitor = await currentVisitor();
    if (!LIMITS.control.take(visitor.id)) throw tooMany();
    const read = body.safeParse(await readJson(request, 1024));
    if (!read.success) throw new HttpError(400, "Choose one of the agents on the page.");
    return inviteGuest(visitor, read.data.name);
  });
}
