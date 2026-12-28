import { randomInt } from "node:crypto";
import { loadKeys } from "../agents/keys";
import { type Llm, llmFromEnv } from "../agents/llm";
import { joinTeam } from "../agents/team";
import { FAIR_FROM } from "../core/classroom";
import type { OwnPhoto } from "../core/studio/own-photo";
import { mathsSeed, topicsFor } from "../core/subjects/maths";
import type { Level } from "../core/subjects/maths-topics";
import type { TaskSkill } from "../hub/db";
import { isStopped } from "../hub/log";
import { invitedGuests, SPECIALISTS, welcomeOwner } from "../hub/seed";
import { HttpError } from "./http";
import { pinTask } from "./run";
import type { Visitor } from "./visitor";

/** Specialists join when their skill is first needed, each with its own owner, key and signed message. */
async function bringIn(visitor: Visitor, skill: TaskSkill): Promise<void> {
  const { hub, team } = visitor;
  const here = invitedGuests(hub);
  const cast = SPECIALISTS.filter((agent) => agent.skill === skill && !here.includes(agent));
  if (cast.length === 0) return;
  for (const agent of cast) welcomeOwner(hub, agent);
  const names = cast.map((agent) => agent.displayName);
  const { members } = await joinTeam({
    ...{ hub, cast, keys: loadKeys(visitor.id, names) },
    llm: llmFromEnv(process.env),
  });
  for (const [id, member] of members) team.members.set(id, member);
}

/** What the person may choose: how hard the maths is, or a photo of their own. Never the numbers in a class. */
export type Choice = { level?: Level | null; topic?: number | null; photo?: OwnPhoto };

function mathsTopic({ level = null, topic = null }: Choice): number {
  if (topic !== null) return topic;
  const open = topicsFor(level);
  return open[randomInt(open.length)].index;
}

/** Asks for one kind of work. The number is chosen here, so the teacher cannot choose an easy task. */
export async function askForTask(
  visitor: Visitor,
  skill: TaskSkill,
  llm?: Llm,
  choice: Choice = {},
): Promise<{ pinned: number }> {
  if (isStopped(visitor.hub)) throw new HttpError(409, "Everything is stopped. Resume first.");
  await bringIn(visitor, skill);
  const seed = randomInt(FAIR_FROM, 10_000);
  const classNumber = skill === "maths" ? mathsSeed(mathsTopic(choice), seed) : seed;
  return pinTask(visitor, { classNumber, task: skill, photo: choice.photo }, llm);
}
