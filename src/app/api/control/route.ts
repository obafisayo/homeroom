import { z } from "zod";
import { addNote, approve, resetTrust, resumeAll } from "@/hub/control";
import { getJob } from "@/hub/jobs";
import { isStopped } from "@/hub/log";
import { approval, teacherView } from "@/hub/view";
import { HttpError, readJson, respond, tooMany } from "@/server/http";
import { LIMITS } from "@/server/limits";
import { pauseAgent, resumeAgent, stopEverything } from "@/server/run";
import { currentVisitor } from "@/server/visitor";

const id = z.string().min(1).max(64);
const reason = z.string().trim().min(1).max(300);
const body = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("stopAll"), reason: reason.default("Stopped by the teacher") }),
  z.strictObject({ action: z.literal("resumeAll"), reason: reason.default("Resumed by the teacher") }),
  z.strictObject({ action: z.literal("note"), reason }),
  z.strictObject({
    action: z.literal("approve"),
    jobId: id,
    reason: reason.default("Approved by the teacher"),
  }),
  z.strictObject({
    action: z.literal("pause"),
    agentId: id,
    reason: reason.default("Paused by the teacher"),
  }),
  z.strictObject({
    action: z.literal("resume"),
    agentId: id,
    reason: reason.default("Resumed by the teacher"),
  }),
  // Lifting a quarantine is a bigger decision, so the person must say why.
  z.strictObject({ action: z.literal("resetTrust"), agentId: id, reason }),
]);

export function POST(request: Request) {
  return respond(async () => {
    const visitor = await currentVisitor();
    const { hub } = visitor;
    const read = body.safeParse(await readJson(request, 2048));
    if (!read.success) throw new HttpError(400, "That action is missing something, or its text is too long.");
    const order = read.data;
    // Stop is never limited. Stopping twice changes and logs nothing, so it cannot be used to fill the log.
    if (order.action !== "stopAll" && !LIMITS.control.take(visitor.id)) throw tooMany();

    const run = () => {
      switch (order.action) {
        case "stopAll":
          return stopEverything(visitor, order.reason);
        case "resumeAll":
          return isStopped(hub) ? resumeAll(hub, order.reason) : { ok: true as const, data: null };
        case "note":
          return addNote(hub, order.reason);
        case "approve": {
          if (teacherView(hub, null).job?.id !== order.jobId)
            throw new HttpError(409, "That job is no longer here. The page now shows the latest one.");
          const { allowed, waitingFor } = approval(hub, getJob(hub, order.jobId));
          if (!allowed) throw new HttpError(409, `${waitingFor}.`);
          return approve(hub, order.jobId, order.reason);
        }
        case "pause":
          return pauseAgent(visitor, order.agentId, order.reason);
        case "resume":
          return resumeAgent(visitor, order.agentId, order.reason);
        case "resetTrust":
          return resetTrust(hub, order.agentId, order.reason);
      }
    };
    const reply = run();
    if (!reply.ok && "reason" in reply) throw new HttpError(409, `${reply.reason}.`);
    return { ok: true };
  });
}
