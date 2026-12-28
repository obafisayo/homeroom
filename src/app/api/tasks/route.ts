import { z } from "zod";
import { TASK_SKILLS } from "@/core/schemas";
import { tasksView } from "@/hub/view-tasks";
import { HttpError, readJson, respond } from "@/server/http";
import { takeNewClass } from "@/server/limits";
import { liveAi, needLive } from "@/server/live";
import { askForTask } from "@/server/tasks";
import { currentVisitor } from "@/server/visitor";

const body = z.strictObject({ skill: z.enum(TASK_SKILLS) });

export function GET() {
  return respond(async () => {
    const visitor = await currentVisitor({ create: true });
    const active = visitor.run?.active ? visitor.run.jobId : null;
    return {
      live: liveAi() !== null,
      waiting: (visitor.queue ?? []).flatMap(({ id, task }) => (task ? [{ id, skill: task }] : [])),
      tasks: tasksView(visitor.hub).map((task) => ({
        ...task,
        running: task.id === active,
        problem:
          visitor.problems?.get(task.id) ??
          (task.status === "open" && task.id !== active ? "The server restarted. Ask again." : null),
      })),
    };
  });
}

/** Asks for a poster, a photo edit, or a science or English class. Real AI works on it. */
export function POST(request: Request) {
  return respond(async () => {
    const visitor = await currentVisitor();
    const read = body.safeParse(await readJson(request, 256));
    if (!read.success) throw new HttpError(400, "Choose one of the kinds of work on the page.");
    needLive();
    const full = takeNewClass(visitor.id);
    if (full) throw new HttpError(429, full);
    return askForTask(visitor, read.data.skill);
  });
}
