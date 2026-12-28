import { loadKeys } from "../agents/keys";
import { AiError, type Llm, llmFromEnv, MissingAnswer } from "../agents/llm";
import { answerTeacher } from "../agents/talk";
import { joinTeam } from "../agents/team";
import type { Ask } from "../core/talk";
import { readyAsks } from "../core/talk";
import { getJob } from "../hub/jobs";
import { isStopped } from "../hub/log";
import { agentsOf, contractNow } from "../hub/progress";
import { GUESTS, invitedGuests, SUBJECT_GUESTS, welcomeOwner } from "../hub/seed";
import { askAgent, closeAsk } from "../hub/talk";
import { practiceOf } from "../hub/work";
import { HttpError, tooMany } from "./http";
import { LIMITS } from "./limits";
import { liveAi, needLive } from "./live";
import { usesRecordings } from "./run";
import type { Visitor } from "./visitor";

const ALL_GUESTS = [...GUESTS, ...SUBJECT_GUESTS];
type Wanted = { contractId: string; ready?: number; text?: string };

/** Turns the click into a question. Free text needs live AI, because it cannot have a saved answer. */
function askFrom({ hub }: Visitor, { contractId, ready, text }: Wanted, live: boolean): Ask {
  const contract = contractNow(hub, contractId);
  if (!contract?.output) throw new HttpError(409, "You can ask once the work is handed in.");
  if (text !== undefined) {
    if (!live) throw new HttpError(409, "Your own questions need live AI. This copy uses recorded answers.");
    return { topic: "own", item: null, text };
  }
  const count = contract.skill === "write_practice" ? practiceOf(contract).length : 0;
  const ask = readyAsks(contract.skill, count)[ready ?? -1];
  if (!ask) throw new HttpError(400, "Choose one of the questions on the page.");
  return ask;
}

/** Asks one agent and waits for its answer, which reaches the hub as a signed message. */
export async function ask(visitor: Visitor, wanted: Wanted, llm?: Llm): Promise<{ answered: true }> {
  const { hub, team } = visitor;
  const live = llm ? llm.mode !== "replay" : !usesRecordings() || liveAi() !== null;
  if (visitor.asking) throw new HttpError(409, "An agent is still answering your last question.");
  const contract = contractNow(hub, wanted.contractId);
  // Saved answers exist only for the ready-made questions about classes 1 to 5.
  const job = contract && getJob(hub, contract.jobId);
  const needsLive = wanted.text !== undefined || (job && (job.mistake !== null || job.task !== null));
  if (!llm && needsLive && live && !LIMITS.liveAsksForAll.take("everyone")) throw tooMany();
  const open = askAgent(hub, wanted.contractId, askFrom(visitor, wanted, live));
  const member = team.members.get(open.agentId);
  if (!member) throw new HttpError(409, "That agent is not running here.");
  const stop = new AbortController();
  visitor.asking = stop;
  try {
    const brain = llm ?? (needsLive ? needLive() : llmFromEnv(process.env));
    await answerTeacher({ ...member, llm: brain, signal: stop.signal }, open);
    return { answered: true };
  } catch (error) {
    if (stop.signal.aborted || isStopped(hub)) throw new HttpError(409, "Stopped before it answered.");
    if (error instanceof MissingAnswer)
      throw new HttpError(409, `There is no recorded answer from ${member.name} for this.`);
    if (error instanceof AiError) throw new HttpError(409, error.message);
    throw error;
  } finally {
    visitor.asking = null;
    closeAsk(hub, open.askId);
  }
}

/** The guests, and whether each has joined. */
export const guestList = ({ hub }: Pick<Visitor, "hub">) => {
  const invited = invitedGuests(hub);
  return ALL_GUESTS.map((guest) => {
    const ownerId = guest.ownerName.toLowerCase().replaceAll(" ", "-");
    const [agent] = invited.includes(guest) ? agentsOf(hub, ownerId) : [];
    return {
      name: guest.displayName,
      owner: guest.ownerName,
      skill: guest.skill,
      agentId: agent?.id ?? null,
    };
  });
};

/** The guest joins by itself, with its own key and a signed message, even while a job is running. */
export async function inviteGuest(visitor: Visitor, name: string): Promise<{ joined: true }> {
  const guest = ALL_GUESTS.find((member) => member.displayName === name);
  if (!guest) throw new HttpError(400, "Choose one of the agents on the page.");
  const { hub, team, run } = visitor;
  if (isStopped(hub)) throw new HttpError(409, "Everything is stopped. Resume first.");
  if (guestList(visitor).some((known) => known.name === name && known.agentId))
    throw new HttpError(409, `${name} has already joined.`);
  welcomeOwner(hub, guest);
  const keys = loadKeys(visitor.id, [name]);
  const { members } = await joinTeam({ hub, keys, llm: llmFromEnv(process.env), cast: [guest] });
  for (const [id, member] of members) {
    team.members.set(id, member);
    run?.add(id, member);
  }
  return { joined: true };
}
