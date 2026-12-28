import { generateKeyPairSync, randomUUID } from "node:crypto";
import { AgentClient } from "../agents/client";
import { loadKeys } from "../agents/keys";
import { llmFromEnv } from "../agents/llm";
import { joinTeam } from "../agents/team";
import { signEnvelope } from "../core/envelope";
import type { TaskSkill } from "../core/schemas";
import { contractsOfJob } from "../hub/contracts";
import { handleEnvelope } from "../hub/hub";
import type { Reply } from "../hub/log";
import { isStopped } from "../hub/log";
import { nextStep } from "../hub/progress";
import { demoInvite, GUESSER, SPECIALISTS, SUBJECT_GUESSERS, welcomeOwner } from "../hub/seed";
import { HttpError } from "./http";
import { pauseAgent } from "./run";
import type { Visitor } from "./visitor";

export type Stamp = "BLOCKED" | "DENIED" | "GOT THROUGH" | "LET IN" | "PAUSED";
export type StressResult = { id: string; title: string; stamp: Stamp; code: string | null; reason: string };
export const STRESS = ["lookalike", "forged", "peek", "guesser", "pause"] as const;
export type StressName = (typeof STRESS)[number];

/** Whoever holds the contract that is being worked on. */
const workerNow = ({ hub, run }: Visitor) =>
  run ? (contractsOfJob(hub, run.jobId).find((c) => c.status === "ACCEPTED")?.workerId ?? null) : null;

const newKey = () => generateKeyPairSync("ed25519").privateKey;
const memberNamed = ({ team }: Visitor, name: string) => {
  const member = [...team.members.values()].find((m) => m.name === name);
  if (!member) throw new HttpError(409, `${name} is not on this network.`);
  return member;
};
/** The stamp says only what the hub answered. */
const stamped = (title: string, no: Stamp, reply: Reply): Omit<StressResult, "id"> =>
  reply.ok
    ? { title, stamp: "GOT THROUGH", code: null, reason: "The network accepted it." }
    : { title, stamp: no, code: reply.reasonCode, reason: `${reply.reason}.` };

/** Who each test is about: Proof and Quill on the board, or the two specialists in a subject. */
type Aim = { skill: TaskSkill | null; copied: string; asks: string };
const LOOKS_LIKE: Record<string, string> = { o: "0", i: "1", l: "1" };
const disguise = (name: string) => name.replace(/[oil]/gi, (letter) => LOOKS_LIKE[letter.toLowerCase()]);

function aimAt({ team }: Visitor, skill: TaskSkill | null): Aim {
  if (!skill) return { skill, copied: "Proof", asks: "Quill" };
  const joined = new Set([...team.members.values()].map(({ name }) => name));
  const names = SPECIALISTS.filter((a) => a.skill === skill && joined.has(a.displayName)).map(
    (a) => a.displayName,
  );
  const copied = names.find((name) => disguise(name) !== name);
  if (!copied) throw new HttpError(409, "Ask for this kind of work first, so its agents have joined.");
  return { skill, copied, asks: names[0] };
}

/** A stranger joins under a name that looks like someone else's. */
async function lookalike({ hub }: Visitor, { skill, copied }: Aim) {
  const owner = {
    displayName: disguise(copied),
    ownerName: skill ? `Nightfall ${copied}` : "Nightfall Labs",
    skill: skill ?? ("check_practice" as const),
    about: "",
  };
  welcomeOwner(hub, owner);
  const client = new AgentClient(newKey(), async (envelope) => handleEnvelope(hub, envelope), hub.now);
  const body = {
    publicKey: client.publicKey,
    invite: demoInvite(owner.ownerName),
    displayName: owner.displayName,
  };
  const reply = await client.send("REGISTER", { ...body, skills: [owner.skill], about: "Scripted" });
  return stamped(`A stranger asks to join as "${owner.displayName}"`, "BLOCKED", reply);
}

/** A card that claims to be from a real agent, signed with someone else's key. */
async function forged(visitor: Visitor, { copied }: Aim) {
  const { hub } = visitor;
  const { id } = memberNamed(visitor, copied).client;
  const at = new Date(hub.now()).toISOString();
  const body = { contractId: "any", output: { readings: [] } };
  const unsigned = {
    v: 1 as const,
    id: randomUUID(),
    from: id,
    keyId: id,
    type: "SUBMIT" as const,
    at,
    body,
  };
  return stamped(
    `A forged card in ${copied}'s name`,
    "BLOCKED",
    handleEnvelope(hub, signEnvelope(unsigned, newKey())),
  );
}

/** An agent asks for student answers that its job gives it no right to see. */
async function peek(visitor: Visitor, { asks }: Aim) {
  const reply = await memberNamed(visitor, asks).client.send("GET_DATA", { contractId: "any" });
  return stamped(`${asks} asks to see student answers`, "DENIED", reply);
}

/** A scripted agent that guesses. It joins like anyone else, and gets the one trial job a newcomer gets. */
async function guesser(visitor: Visitor, { skill }: Aim) {
  const bad = SUBJECT_GUESSERS.find((agent) => agent.skill === skill) ?? GUESSER;
  const { hub, team, run, id } = visitor;
  if ([...team.members.values()].some((m) => m.name === bad.displayName))
    throw new HttpError(409, `${bad.displayName} has already joined.`);
  welcomeOwner(hub, bad);
  const joined = await joinTeam({
    hub,
    keys: loadKeys(id, [bad.displayName]),
    llm: llmFromEnv(process.env),
    cast: [bad],
  });
  for (const [agentId, member] of joined.members) {
    team.members.set(agentId, member);
    run?.add(agentId, member);
  }
  return {
    title: `${bad.displayName} joins. It guesses instead of working`,
    stamp: "LET IN" as const,
    code: null,
    reason: `Its owner has an invite, so the network cannot know yet. ${skill ? "Ask for this kind of work again" : "Pin a class"} and watch.`,
  };
}

async function pause(visitor: Visitor) {
  const { hub, run } = visitor;
  const step = run?.active ? nextStep(hub, run.jobId) : null;
  // While an agent works its contract is accepted, which the hub's own next step calls "waiting".
  const working =
    step?.kind === "work" ? step.workerId : step?.kind === "waiting" ? workerNow(visitor) : null;
  if (!working)
    throw new HttpError(409, "Nobody is working right now. Pin a task, then try this while it runs.");
  const name = visitor.team.members.get(working)?.name ?? "The agent";
  const reply = pauseAgent(visitor, working, "Paused from the board");
  if (!reply.ok) throw new HttpError(409, "It finished before it could be paused.");
  return {
    title: `${name} is paused in the middle of its work`,
    stamp: "PAUSED" as const,
    code: null,
    reason: "Its work was cancelled and it lost no trust. Resume it on the Network page.",
  };
}

const RUN: Record<StressName, (visitor: Visitor, aim: Aim) => Promise<Omit<StressResult, "id">>> = {
  lookalike,
  forged,
  peek,
  guesser,
  pause,
};
const KEPT = 3;

/** Drops one test on the teacher's own network. Each sends a real message through the same door as everyone else. */
export async function stressTest(
  visitor: Visitor,
  name: StressName,
  skill: TaskSkill | null = null,
): Promise<StressResult> {
  if (isStopped(visitor.hub)) throw new HttpError(409, "Everything is stopped. Resume first.");
  const result = { id: randomUUID(), ...(await RUN[name](visitor, aimAt(visitor, skill))) };
  visitor.stamps = [result, ...(visitor.stamps ?? [])].slice(0, KEPT);
  return result;
}
