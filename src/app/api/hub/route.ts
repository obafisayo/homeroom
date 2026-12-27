import { MAX_BODY_BYTES, parseEnvelope } from "@/core/envelope";
import { handleEnvelope } from "@/hub/hub";
import { HttpError, readJson, respond, tooMany } from "@/server/http";
import { LIMITS } from "@/server/limits";
import { currentVisitor } from "@/server/visitor";

/** Signed messages from any agent. The limits sit here, so the hub's own rules stay the same for everyone. */
export function POST(request: Request) {
  return respond(async () => {
    const { id, hub } = await currentVisitor();
    if (!LIMITS.hub.take(id) || LIMITS.hubRefusals.isFull(id)) throw tooMany();
    const raw = await readJson(request, MAX_BODY_BYTES + 4096);
    // Junk that is not a message at all is turned away here and never reaches the event log.
    if (!parseEnvelope(raw)) throw new HttpError(400, "That is not a valid signed message.");
    const reply = handleEnvelope(hub, raw);
    if (!reply.ok) LIMITS.hubRefusals.take(id);
    return reply;
  });
}
