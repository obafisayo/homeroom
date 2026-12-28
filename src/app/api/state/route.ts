import { RECORDED_CLASSES } from "@/agents/team";
import { TABLE_RULES } from "@/core/questions";
import { lensOf } from "@/hub/lens";
import { previewClass, teacherView } from "@/hub/view";
import { activityView } from "@/hub/view-activity";
import { boardView } from "@/hub/view-board";
import { networkView } from "@/hub/view-network";
import { taskNow } from "@/hub/view-tasks";
import { HttpError, respond } from "@/server/http";
import { liveAi } from "@/server/live";
import { usesRecordings } from "@/server/run";
import { guestList } from "@/server/talk";
import { currentVisitor } from "@/server/visitor";

const CUT_SHORT = "The server restarted during this job. Start it again.";

/** ?class=2 shows a class before any job. ?show= is for the Network and Activity pages. Otherwise it is the job. */
export function GET(request: Request) {
  return respond(async () => {
    const query = new URL(request.url).searchParams;
    const wanted = query.get("class");
    if (wanted !== null) {
      const choice = RECORDED_CLASSES.find((c) => String(c.classSeed) === wanted);
      if (!choice) throw new HttpError(404, "There is no such class.");
      return previewClass(choice.classSeed, choice.ruleName);
    }
    const visitor = await currentVisitor({ create: true });
    const { hub, run } = visitor;
    const show = query.get("show");
    if (show === "network") return networkView(hub);
    if (show === "lens") {
      const lens = lensOf(hub, query.get("job") ?? "", query.get("agent") ?? "");
      if (!lens) throw new HttpError(404, "There is no such agent.");
      return lens;
    }
    if (show === "activity") return activityView(hub);
    const after = query.get("after");
    const seq = after === null ? null : Number(after);
    if (seq !== null && !Number.isSafeInteger(seq)) throw new HttpError(400, "after must be a whole number.");
    const view = teacherView(hub, seq, query.get("job"));
    const active = run?.active ? run.jobId : null;
    const problemWith = ({ id, status }: { id: string; status: string }) =>
      visitor.problems?.get(id) ?? (status === "open" && id !== active ? CUT_SHORT : null);
    const opOf = (number: number) =>
      TABLE_RULES[RECORDED_CLASSES.find((c) => c.classSeed === number)?.ruleName ?? "addBoth"].op;
    return {
      ...view,
      job: view.job && { ...view.job, problem: problemWith(view.job) },
      board: boardView(hub),
      queue: (visitor.queue ?? [])
        .filter(({ task }) => !task)
        .map(({ id, classNumber, made }) => ({
          id,
          number: classNumber,
          op: made?.mistake.op ?? opOf(classNumber),
        })),
      runningJob: active,
      taskNow: active === null ? null : taskNow(hub),
      stamps: visitor.stamps ?? [],
      // New classes always use real AI, whatever the rest of the site does.
      recorded: usesRecordings() && !view.job?.isNew,
      live: liveAi() !== null,
      guests: guestList({ hub }),
      running: active !== null,
      classes: RECORDED_CLASSES.map((c) => ({ number: c.classSeed, op: TABLE_RULES[c.ruleName].op })),
    };
  });
}
