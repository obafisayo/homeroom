import { randomInt } from "node:crypto";
import { loadKeys } from "../agents/keys";
import { type Llm, llmFromEnv } from "../agents/llm";
import { joinTeam } from "../agents/team";
import { FAIR_FROM } from "../core/classroom";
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

/** Asks for one kind of work. The number is chosen here, so the teacher cannot choose an easy task. */
export async function askForTask(visitor: Visitor, skill: TaskSkill, llm?: Llm): Promise<{ pinned: number }> {
  if (isStopped(visitor.hub)) throw new HttpError(409, "Everything is stopped. Resume first.");
  await bringIn(visitor, skill);
  return pinTask(visitor, skill, randomInt(FAIR_FROM, 10_000), llm);
}
