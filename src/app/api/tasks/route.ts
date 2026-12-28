import { z } from "zod";
import { TASK_SKILLS } from "@/core/schemas";
import { canBeCropped, ownPhotoSchema } from "@/core/studio/own-photo";
import { LEVELS, MATHS_TOPICS } from "@/core/subjects/maths-topics";
import { tasksView } from "@/hub/view-tasks";
import { HttpError, readJson, respond } from "@/server/http";
import { takeNewClass } from "@/server/limits";
import { liveAi, needLive } from "@/server/live";
import { askForTask } from "@/server/tasks";
import { currentVisitor } from "@/server/visitor";

const body = z.union([
  z.strictObject({ skill: z.enum(TASK_SKILLS) }),
  z.strictObject({
    skill: z.literal("maths"),
    level: z.enum(LEVELS).nullable(),
    topic: z
      .number()
      .int()
      .min(0)
      .max(MATHS_TOPICS.length - 1)
      .nullable(),
  }),
  z.strictObject({ skill: z.literal("edit_image"), photo: ownPhotoSchema }),
]);
/** The names only. The mistakes that go with them stay on the server. */
const TOPICS = MATHS_TOPICS.map(({ level, name }, index) => ({ level, name, index }));

export function GET() {
  return respond(async () => {
    const visitor = await currentVisitor({ create: true });
    const active = visitor.run?.active ? visitor.run.jobId : null;
    return {
      live: liveAi() !== null,
      topics: TOPICS,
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

/** Asks for a poster, a photo edit, or a maths, science or English class. Real AI works on it. */
export function POST(request: Request) {
  return respond(async () => {
    const visitor = await currentVisitor();
    const read = body.safeParse(await readJson(request, 4096));
    if (!read.success) throw new HttpError(400, "Choose one of the kinds of work on the page.");
    const { skill, ...choice } = read.data;
    if ("photo" in choice && !canBeCropped(choice.photo))
      throw new HttpError(
        400,
        "What you marked does not suit this shape. Mark a larger or smaller part, or choose another shape.",
      );
    needLive();
    const full = takeNewClass(visitor.id);
    if (full) throw new HttpError(429, full);
    return askForTask(visitor, skill, undefined, choice);
  });
}
