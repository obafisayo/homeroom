import { generateKeyPairSync, randomUUID } from "node:crypto";
import { AgentClient } from "../agents/client";
import { loadKeys } from "../agents/keys";
import { llmFromEnv } from "../agents/llm";
import { joinTeam } from "../agents/team";
import { signEnvelope } from "../core/envelope";
import { contractsOfJob } from "../hub/contracts";
import { handleEnvelope } from "../hub/hub";
import type { Reply } from "../hub/log";
import { isStopped } from "../hub/log";
import { nextStep } from "../hub/progress";
import { demoInvite, GUESSER, welcomeOwner } from "../hub/seed";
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

/** A stranger joins under a name that looks like Proof. */
async function lookalike({ hub }: Visitor) {
  const owner = {
    displayName: "Pr00f",
    ownerName: "Nightfall Labs",
    skill: "check_practice",
    about: "",
  } as const;
  welcomeOwner(hub, owner);
  const client = new AgentClient(newKey(), async (envelope) => handleEnvelope(hub, envelope), hub.now);
  const body = {
    publicKey: client.publicKey,
    invite: demoInvite(owner.ownerName),
    displayName: owner.displayName,
  };
  const reply = await client.send("REGISTER", { ...body, skills: [owner.skill], about: "Scripted" });
  return stamped('A stranger asks to join as "Pr00f"', "BLOCKED", reply);
}

/** A card that claims to be from Proof, signed with someone else's key. */
async function forged(visitor: Visitor) {
  const { hub } = visitor;
  const { id } = memberNamed(visitor, "Proof").client;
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
    "A forged card in Proof's name",
    "BLOCKED",
    handleEnvelope(hub, signEnvelope(unsigned, newKey())),
  );
}

/** Quill asks for student answers that a Writer has no right to see. */
async function peek(visitor: Visitor) {
  const reply = await memberNamed(visitor, "Quill").client.send("GET_DATA", { contractId: "any" });
  return stamped("Quill asks to see student answers", "DENIED", reply);
}

/** A scripted agent that guesses. It joins like anyone else, and gets the one trial job a newcomer gets. */
async function guesser(visitor: Visitor) {
  const { hub, team, run, id } = visitor;
  if ([...team.members.values()].some((m) => m.name === GUESSER.displayName))
    throw new HttpError(409, `${GUESSER.displayName} has already joined.`);
  welcomeOwner(hub, GUESSER);
  const joined = await joinTeam({
    hub,
    keys: loadKeys(id, [GUESSER.displayName]),
    llm: llmFromEnv(process.env),
    cast: [GUESSER],
  });
  for (const [agentId, member] of joined.members) {
    team.members.set(agentId, member);
    run?.add(agentId, member);
  }
  return {
    title: `${GUESSER.displayName} joins. It guesses instead of working`,
    stamp: "LET IN" as const,
    code: null,
    reason: "Its owner has an invite, so the network cannot know yet. Pin a class and watch.",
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

const RUN: Record<StressName, (visitor: Visitor) => Promise<Omit<StressResult, "id">>> = {
  lookalike,
  forged,
  peek,
  guesser,
  pause,
};
const KEPT = 3;

/** Drops one test on the teacher's own network. Each sends a real message through the same door as everyone else. */
export async function stressTest(visitor: Visitor, name: StressName): Promise<StressResult> {
  if (isStopped(visitor.hub)) throw new HttpError(409, "Everything is stopped. Resume first.");
  const result = { id: randomUUID(), ...(await RUN[name](visitor)) };
  visitor.stamps = [result, ...(visitor.stamps ?? [])].slice(0, KEPT);
  return result;
}
