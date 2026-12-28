import { desc } from "drizzle-orm";
import type { Skill } from "../core/schemas";
import { OWNER_CAP } from "../core/trust";
import { HUB, TEACHER } from "./contracts";
import { agents, contracts, events, type Hub, jobs, trustEvents } from "./db";
import type { Discovery } from "./discovery";
import { inWords, jobName, trustReason } from "./reasons";
import { whyChosen } from "./view-team";

type Event = typeof events.$inferSelect;
type Detail = Partial<Discovery> & {
  agentId?: string;
  jobId?: string;
  newContractId?: string;
  points?: number;
  tier?: string;
  matched?: number;
  wrong?: number;
};
type Line = { did: string; why: string; result: string };

const LIMIT = 500;
const WORK: Record<Skill, string> = {
  diagnose: "find the mistake",
  write_practice: "write the practice",
  check_practice: "check the practice",
  design: "design a poster",
  edit_image: "edit a photo",
  maths: "find the mistake",
  design_class: "find the mistake",
  photo_class: "find the mistake",
  science: "find the mistake",
  english: "find the mistake",
};
const MADE: Record<Skill, string> = {
  diagnose: "the mistake it found",
  write_practice: "its practice questions",
  check_practice: "what it read in each story",
  design: "two posters",
  edit_image: "its photo edit",
  maths: "the mistake it found",
  design_class: "the mistake it found",
  photo_class: "the mistake it found",
  science: "the mistake it found",
  english: "the mistake it found",
};
const SOMEONE: Record<Skill, string> = {
  diagnose: "someone to find the mistake",
  write_practice: "a writer",
  check_practice: "a checker",
  design: "a designer",
  edit_image: "a photo editor",
  maths: "a maths agent",
  design_class: "a design teacher",
  photo_class: "a photo teacher",
  science: "a science agent",
  english: "an English agent",
};
const TRIED: Record<string, string> = {
  REGISTER: "join the network",
  DISCOVER: "look for an agent",
  OFFER: "hire an agent",
  ACCEPT: "accept work",
  SUBMIT: "hand in work",
  DECLINE: "turn down work",
  GET_DATA: "see student answers",
  REVIEW: "leave a review",
  SAY: "answer the teacher",
  ASK: "ask",
  STOP_ALL: "stop everything",
  RESUME_ALL: "turn the network back on",
  STOP_NOTE: "add a note",
  PAUSE: "pause",
  RESUME: "resume",
  RESET_TRUST: "reset",
  APPROVE: "approve the practice",
};
const signed = (points: number) => (points > 0 ? `+${points}` : String(points).replace("-", "\u2212"));

/**
 * The hub logs its verdict just before the action that caused it, because both are one transaction.
 * People expect the cause first, so it is moved in front of the hub's own lines.
 */
function causeFirst(log: Event[]): Event[] {
  const ordered: Event[] = [];
  let verdicts: Event[] = [];
  for (const event of log) {
    if (event.actorId === HUB) verdicts.push(event);
    else {
      // Work that ran out of time was closed before this action, so it stays in front.
      const closed = verdicts.findLastIndex((verdict) => verdict.action === "EXPIRE") + 1;
      ordered.push(...verdicts.slice(0, closed), event, ...verdicts.slice(closed));
      verdicts = [];
    }
  }
  ordered.push(...verdicts);
  return ordered;
}

/** The whole log in plain words, newest first. IDs, keys and signatures are never passed on. */
export function activityView(hub: Hub) {
  const newest = hub.db
    .select()
    .from(events)
    .orderBy(desc(events.seq))
    .limit(LIMIT + 1)
    .all();
  const log = causeFirst(newest.slice(0, LIMIT).reverse());
  const everyone = hub.db.select().from(agents).orderBy(agents.joinOrder).all();
  const names = new Map(everyone.map((agent) => [agent.id, agent.displayName]));
  const work = new Map(
    hub.db
      .select()
      .from(contracts)
      .all()
      .map((contract) => [contract.id, contract]),
  );
  const classes = new Map(
    hub.db
      .select()
      .from(jobs)
      .all()
      .map((job) => [job.id, jobName(job)]),
  );
  const changes = new Map(
    hub.db
      .select()
      .from(trustEvents)
      .all()
      .map((change) => [change.contractId, change]),
  );

  const describe = (event: Event): Line => {
    const { action, actorId, reason } = event;
    const detail = (event.detail ?? {}) as Detail;
    const contract = work.get(event.contractId ?? "");
    const hired = work.get(detail.newContractId ?? "") ?? contract;
    const skill = contract?.skill ?? "diagnose";
    const about = names.get(detail.agentId ?? "") ?? "an agent";
    const worker = names.get(contract?.workerId ?? "") ?? "an agent";
    const inClass = ` for ${classes.get(contract?.jobId ?? detail.jobId ?? "") ?? "a class"}`;

    if (event.result === "refused") {
      const target = detail.agentId ? ` ${about}` : "";
      const did = TRIED[action]
        ? `Tried to ${TRIED[action]}${target}`
        : "Sent something that is not a message";
      return { did, why: `${reason}.`, result: "Refused" };
    }
    const line = (did: string, why: string, result: string): Line => ({ did, why: `${why}.`, result });
    switch (action) {
      case "REGISTER":
        return line("Joined the network", "Its owner gave it an invite", "Starts with trust of 50");
      case "POST_JOB":
        return line(
          `Started ${classes.get(contract?.jobId ?? "")}`,
          skill === "design" || skill === "edit_image"
            ? "The teacher asked for it"
            : "To find the mistake the class shares",
          `The network chose ${worker}`,
        );
      case "DISCOVER": {
        const [first] = detail.ranked ?? [];
        const next = detail.ranked?.length === 1 ? "1 agent" : `${detail.ranked?.length ?? 0} agents`;
        const wanted = reason.replace("Looked for ", "") as Skill;
        const why =
          wanted === "check_practice"
            ? "The practice must be read by someone else"
            : "The class needs practice for its mistake";
        return line(
          `Looked for ${SOMEONE[wanted]}${inClass}`,
          why,
          first
            ? `Found ${next}: ${first.displayName}${detail.ranked?.length === 1 ? "" : " ranked first"}`
            : "Found nobody",
        );
      }
      case "OFFER": {
        const chosen = names.get(hired?.workerId ?? "") ?? "an agent";
        const second = actorId === HUB && skill === "check_practice";
        const did = second
          ? `Asked ${chosen} for a second opinion${inClass}`
          : `Hired ${chosen} to ${WORK[hired?.skill ?? skill]}${inClass}`;
        const { ranked = [], excluded = [] } = detail;
        const picked = whyChosen({ ranked, excluded }, hired?.workerId ?? "");
        const why = picked.charAt(0).toUpperCase() + picked.slice(1);
        return line(did, second ? `The first Checker questioned a story. ${why}` : why, "Offer sent");
      }
      case "ACCEPT":
        return line(
          `Agreed to ${WORK[skill]}${inClass}`,
          contract?.requesterId === TEACHER || contract?.requesterId === HUB
            ? "The network offered it the work"
            : `${names.get(contract?.requesterId ?? "")} offered it the work`,
          "Work started",
        );
      case "ASK":
        return line(
          `Asked ${about} a question`,
          `\u201c${reason.replace(/[.?]$/, "")}\u201d`,
          "Waiting for an answer",
        );
      case "SAY":
        return line("Answered the teacher", "The teacher asked", "Trust does not change");
      case "GET_DATA":
        return line(
          `Asked to see student answers${inClass}`,
          "It needs them to find the mistake",
          detail.tier === "rows" ? "Saw student rows, names hidden" : "Saw class totals only",
        );
      case "SUBMIT":
        return line(
          `Handed in ${MADE[skill]}${inClass}`,
          "The work was ready to check",
          "Sent to be checked",
        );
      case "DECLINE":
        return line(
          `Turned down the work to ${WORK[skill]}${inClass}`,
          inWords(contract?.reasonCode),
          "No trust lost",
        );
      case "REVIEW":
        return line("Left a review", "It worked with that agent", "Reviews never change trust");
      case "TEST_RULE":
        return line(
          `Tested ${worker}'s rule${inClass}`,
          "On answers the agent never saw",
          `Predicted ${detail.matched} of ${detail.wrong} wrong answers`,
        );
      case "CHECK_MATHS": {
        const found = Array.isArray(event.detail) ? event.detail.length : 0;
        return line(
          `Checked the maths in ${worker}'s questions${inClass}`,
          "Code works out every sum itself",
          found === 0 ? "No problems" : found === 1 ? "1 problem" : `${found} problems`,
        );
      }
      case "CHECK_TASK": {
        const found = Array.isArray(event.detail) ? event.detail.length : 0;
        return line(
          `Measured ${worker}'s work${inClass}`,
          "Part of the test was never shown to the agent",
          found === 0 ? "No problems" : found === 1 ? "1 problem" : `${found} problems`,
        );
      }
      case "TASTE":
        return line("Picked a poster", reason, "Trust does not change");
      case "WORK_PASSED":
      case "WORK_FAILED": {
        const points = changes.get(event.contractId)?.points ?? 0;
        const why = trustReason(event.reasonCode ?? "", points, OWNER_CAP);
        const result =
          points === 0 ? `${worker}'s trust did not change` : `${worker}'s trust: ${signed(points)}`;
        return line(
          `${action === "WORK_PASSED" ? "Passed" : "Failed"} ${worker}'s work${inClass}`,
          why,
          result,
        );
      }
      case "QUARANTINE":
        return line(
          `Put ${about} in quarantine`,
          inWords(event.reasonCode),
          "It can do nothing until a person resets it",
        );
      case "EXPIRE":
        return line(
          `Closed ${worker}'s work${inClass}`,
          inWords(event.reasonCode),
          event.reasonCode === "NEVER_DELIVERED"
            ? `${worker}'s trust: ${signed(changes.get(event.contractId)?.points ?? 0)}`
            : "No trust lost",
        );
      case "ASK_TEACHER":
        return line(`Asked the teacher to decide${inClass}`, reason, "Waiting for a person");
      case "STOP_ALL":
        return line("Stopped everything", reason, "All open work was cancelled");
      case "RESUME_ALL":
        return line("Turned the network back on", reason, "Agents can work again");
      case "STOP_NOTE":
        return line("Added a note about the stop", reason, "Saved");
      case "PAUSE":
        return line(`Paused ${about}`, reason, "Its unfinished work was stopped");
      case "RESUME":
        return line(`Resumed ${about}`, reason, "It can work again");
      case "RESET_TRUST":
        return line(
          `Reset ${about}`,
          reason,
          detail.points
            ? `${about}'s trust: ${signed(detail.points)}. It can work again`
            : "Trust did not change. It can work again",
        );
      case "APPROVE":
        return line(`Approved the practice${inClass}`, reason, "Ready to give to students");
      default:
        return line(action.toLowerCase().replaceAll("_", " "), reason, "Done");
    }
  };

  /** Everyone an entry is about, for the agent filter. An unproven name is never listed. */
  const involved = ({ actorId, contractId, detail }: Event): string[] => {
    const { agentId = "", newContractId = "" } = (detail ?? {}) as Detail;
    const ids = [actorId, agentId, work.get(contractId ?? "")?.workerId, work.get(newContractId)?.workerId];
    return [...new Set(ids.flatMap((id) => names.get(id ?? "") ?? []))];
  };

  return {
    agents: everyone.map((agent) => agent.displayName),
    hasJob: classes.size > 0,
    /** Changes with every entry. Anyone who saves it can later show whether history was altered. */
    fingerprint: newest[0]?.hash ?? null,
    limit: newest.length > LIMIT ? LIMIT : null,
    entries: log.reverse().map((event) => ({
      seq: event.seq,
      at: event.at,
      who:
        event.actorId === TEACHER
          ? "Teacher"
          : event.actorId === HUB
            ? "The network"
            : (names.get(event.actorId) ?? "Unknown sender"),
      byPerson: event.actorId === TEACHER,
      refused: event.result === "refused",
      failed: event.action === "WORK_FAILED",
      code: event.result === "refused" || event.action === "WORK_FAILED" ? event.reasonCode : null,
      involves: involved(event),
      ...describe(event),
    })),
  };
}
export type Activity = ReturnType<typeof activityView>;
export type ActivityEntry = Activity["entries"][number];
