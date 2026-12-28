import type { KeyObject } from "node:crypto";
import { RULE_NAMES, type RuleName } from "../core/questions";
import type { Skill } from "../core/schemas";
import { START_LOOKS } from "../core/studio/starts";
import { handleEnvelope } from "../hub/hub";
import { postJob } from "../hub/jobs";
import { type NextStep, nextStep } from "../hub/progress";
import { CAST, type CastMember, demoInvite, GUESSER } from "../hub/seed";
import { checkPracticeStories } from "./checker";
import { AgentClient, type Transport } from "./client";
import { diagnose, hire } from "./diagnoser";
import type { Llm } from "./llm";
import { designPoster, editPhoto } from "./makers";
import { diagnoseEnglish, diagnoseMaths, diagnoseScience } from "./subject-diagnosers";
import type { Tools } from "./work";
import { writePractice } from "./writer";

type Hub = Parameters<typeof handleEnvelope>[0];
export type ClassChoice = { classSeed: number; ruleName: RuleName };

/** The classes with saved AI responses, one for each rule. Used by the teacher's side only. */
export const RECORDED_CLASSES: ClassChoice[] = RULE_NAMES.map((ruleName, i) => ({
  classSeed: i + 1,
  ruleName,
}));

export type TeamSettings = {
  hub: Hub;
  keys: Record<string, KeyObject>;
  llm: Llm;
  signal?: AbortSignal;
  transport?: Transport;
  say?: (name: string, text: string) => void;
  cast?: CastMember[];
};
/** `script` replaces the AI for a scripted agent, such as the bad agents in the attacks. */
export type Member = Tools & {
  script?: (contractId: string) => Promise<void>;
  /** Aborted when a person pauses this one agent. */
  paused?: AbortSignal;
};
export type Team = { hub: Hub; members: Map<string, Member> };

/** Gives each agent its own key and client, then joins them to the network. */
export async function joinTeam({
  hub,
  keys,
  llm,
  signal,
  transport,
  say,
  cast = CAST,
}: TeamSettings): Promise<Team> {
  const send: Transport = transport ?? (async (envelope) => handleEnvelope(hub, envelope));
  const members = new Map<string, Member>();
  for (const { displayName: name, ownerName, skill, about } of cast) {
    const client = new AgentClient(keys[name], send, hub.now);
    const invite = demoInvite(ownerName);
    const body = { publicKey: client.publicKey, invite, displayName: name, skills: [skill], about };
    const reply = await client.send("REGISTER", body);
    // After a restart an agent has already joined, and the network may be stopped. Both are fine.
    if (!reply.ok && !["ALREADY_REGISTERED", "NETWORK_STOPPED"].includes(reply.reasonCode))
      throw new Error(`${name} could not join: ${reply.reason}`);
    members.set(client.id, {
      name,
      client,
      llm,
      now: hub.now,
      signal: signal ?? new AbortController().signal,
      say: (text) => say?.(name, text),
      script: name.startsWith(GUESSER.displayName) ? (id) => guess(client, id, GUESS[skill]) : undefined,
    });
  }
  return { hub, members };
}

const WORK: Record<Skill, (tools: Tools, contractId: string) => Promise<void>> = {
  diagnose,
  write_practice: writePractice,
  check_practice: checkPracticeStories,
  design: designPoster,
  edit_image: editPhoto,
  maths: diagnoseMaths,
  design_class: diagnoseMaths,
  photo_class: diagnoseMaths,
  science: diagnoseScience,
  english: diagnoseEnglish,
};

const RULE_GUESS = { rule: { top: "2 * a", bottom: "b + 1" }, explanation: "Just a feeling." };
/** What a scripted Hunch hands in without looking. Any other skill gets the formula. */
const GUESS: Partial<Record<Skill, unknown>> = {
  english: { rule: [{ ending: "", drop: 0, add: "zz" }], explanation: "Just a feeling." },
  design: { looks: [START_LOOKS[0].look, START_LOOKS[0].look] },
  edit_image: { crop: { x: 0, y: 0, w: 10, h: 10 }, brightness: 0, contrast: 1 },
};

/** All that the scripted Hunch does. It then asks for the data again, to see whether it still can. */
async function guess(client: AgentClient, contractId: string, output: unknown = RULE_GUESS): Promise<void> {
  await client.send("ACCEPT", { contractId });
  await client.send("SUBMIT", { contractId, output });
  await client.send("GET_DATA", { contractId });
}

export type JobResult = { jobId: string; status: string };

/** Runs one job from start to finish. */
export async function runJob(team: Team, choice: ClassChoice): Promise<JobResult> {
  const { jobId } = postJob(team.hub, { teacherName: "Ms Rivera", ...choice });
  return { jobId, status: await continueJob(team, jobId) };
}

/**
 * Keeps a job moving. It only wakes the right agent: agents decide, and the hub judges.
 * `pauseBefore` lets a script step in at one point and carry on afterwards.
 */
export async function continueJob(
  { hub, members }: Team,
  jobId: string,
  pauseBefore: (step: NextStep) => boolean = () => false,
): Promise<string> {
  const find = (id: string) => {
    const member = members.get(id);
    if (!member) throw new Error(`Agent ${id} is not running here`);
    return member;
  };
  for (;;) {
    const step = nextStep(hub, jobId);
    if (step.kind === "closed") return step.status;
    if (pauseBefore(step)) return "paused by script";
    if (step.kind === "waiting") throw new Error("The job is waiting for work nobody is doing");
    if (step.kind === "work") {
      const worker = find(step.workerId);
      const { paused } = worker;
      try {
        await (worker.script ? worker.script(step.contractId) : WORK[step.skill](worker, step.contractId));
      } catch (error) {
        // A paused agent's work is already cancelled in the hub, so the job can go on without it.
        if (!paused?.aborted) throw error;
      }
    } else if (!(await hire(find(step.leadWorkerId), step.leadId, step.skill))) return "nobody left to hire";
  }
}
