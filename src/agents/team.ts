import type { KeyObject } from "node:crypto";
import { RULE_NAMES, type RuleName } from "../core/questions";
import type { Skill } from "../core/schemas";
import { handleEnvelope } from "../hub/hub";
import { postJob } from "../hub/jobs";
import { nextStep } from "../hub/progress";
import { CAST, demoInvite } from "../hub/seed";
import { checkPracticeStories } from "./checker";
import { AgentClient } from "./client";
import { diagnose, hire } from "./diagnoser";
import type { Llm } from "./llm";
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
  say?: (name: string, text: string) => void;
};
export type Team = { hub: Hub; members: Map<string, Tools> };

/** Gives each agent its own key and client, then joins them to the network. */
export async function joinTeam({ hub, keys, llm, signal, say }: TeamSettings): Promise<Team> {
  const members = new Map<string, Tools>();
  for (const { displayName: name, ownerName, skill, about } of CAST) {
    const client = new AgentClient(keys[name], async (envelope) => handleEnvelope(hub, envelope), hub.now);
    const invite = demoInvite(ownerName);
    const body = { publicKey: client.publicKey, invite, displayName: name, skills: [skill], about };
    const reply = await client.send("REGISTER", body);
    if (!reply.ok && reply.reasonCode !== "ALREADY_REGISTERED")
      throw new Error(`${name} could not join: ${reply.reason}`);
    members.set(client.id, {
      name,
      client,
      llm,
      now: hub.now,
      signal: signal ?? new AbortController().signal,
      say: (text) => say?.(name, text),
    });
  }
  return { hub, members };
}

const WORK: Record<Skill, (tools: Tools, contractId: string) => Promise<void>> = {
  diagnose,
  write_practice: writePractice,
  check_practice: checkPracticeStories,
};

export type JobResult = { jobId: string; status: string };

/** Runs one job. It only wakes the right agent: agents decide, and the hub judges. */
export async function runJob({ hub, members }: Team, choice: ClassChoice): Promise<JobResult> {
  const { jobId } = postJob(hub, { teacherName: "Ms Rivera", ...choice });
  const find = (id: string) => {
    const member = members.get(id);
    if (!member) throw new Error(`Agent ${id} is not running here`);
    return member;
  };
  for (;;) {
    const step = nextStep(hub, jobId);
    if (step.kind === "closed") return { jobId, status: step.status };
    if (step.kind === "waiting") throw new Error("The job is waiting for work nobody is doing");
    if (step.kind === "work") await WORK[step.skill](find(step.workerId), step.contractId);
    else if (!(await hire(find(step.leadWorkerId), step.leadId, step.skill)))
      return { jobId, status: "nobody left to hire" };
  }
}
