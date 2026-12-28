import { RECORDED_CLASSES } from "@/agents/team";
import { TABLE_RULES } from "@/core/questions";
import { previewClass, teacherView } from "@/hub/view";
import { activityView } from "@/hub/view-activity";
import { networkView } from "@/hub/view-network";
import { HttpError, respond } from "@/server/http";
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
    const { hub, run } = await currentVisitor({ create: true });
    const show = query.get("show");
    if (show === "network") return networkView(hub);
    if (show === "activity") return activityView(hub);
    const after = query.get("after");
    const seq = after === null ? null : Number(after);
    if (seq !== null && !Number.isSafeInteger(seq)) throw new HttpError(400, "after must be a whole number.");
    const view = teacherView(hub, seq);
    const mine = view.job && run?.jobId === view.job.id ? run : null;
    return {
      ...view,
      recorded: usesRecordings(),
      guests: guestList({ hub }),
      running: mine?.active ?? false,
      problem: mine ? mine.problem : view.job?.status === "open" ? CUT_SHORT : null,
      classes: RECORDED_CLASSES.map((c) => ({ number: c.classSeed, op: TABLE_RULES[c.ruleName].op })),
    };
  });
}
