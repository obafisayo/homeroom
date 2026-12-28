import { asc, inArray, isNull } from "drizzle-orm";
import { TABLE_RULES } from "../core/questions";
import { TASK_SKILLS, type TaskSkill } from "../core/schemas";
import { trustOf } from "./agents";
import { agents, type Hub, jobs } from "./db";
import { teamOf } from "./view-team";

/** The most cards kept on the board. Older jobs stay in Activity. */
const CARDS = 8;

/**
 * Every task on one board, oldest first, with who was hired and who was passed over.
 * `tasks` names a subject's kinds of work. Without it, this is the fractions board on the Job page.
 */
export function boardView(hub: Hub, tasks: readonly TaskSkill[] | null = null) {
  const all = hub.db
    .select()
    .from(jobs)
    .where(tasks ? inArray(jobs.task, [...tasks]) : isNull(jobs.task))
    .orderBy(asc(jobs.createdAt), asc(jobs.id))
    .all();
  const cards = all.slice(-CARDS).map((job) => {
    const team = teamOf(hub, job.id);
    // An agent that does a different job was never in the running, so it is not "passed over".
    const over = team.flatMap(({ skill, excluded }) =>
      excluded.filter((agent) => agent.reasonCode !== "NO_SKILL").map((agent) => ({ ...agent, skill })),
    );
    const seen = new Set<string>();
    return {
      id: job.id,
      classNumber: job.classSeed,
      op: TABLE_RULES[job.ruleName].op,
      status: job.status,
      edited: job.edited,
      isNew: job.mistake !== null,
      hires: team.map(({ contractId, name, skill, status, why, trust }) => ({
        ...{ contractId, name, skill, status, why, trust },
      })),
      passedOver: over.filter(({ displayName, reasonCode }) => {
        const key = `${displayName} ${reasonCode}`;
        return !seen.has(key) && seen.add(key);
      }),
    };
  });
  const everyone = hub.db.select().from(agents).orderBy(asc(agents.joinOrder)).all();
  // Each board has only its own agents. The Network page has everyone.
  const belongs = (skill: string) =>
    tasks ? tasks.some((task) => task === skill) : !TASK_SKILLS.some((task) => task === skill);
  const here = everyone.filter(({ skills }) => skills.some(belongs));
  return {
    cards,
    agents: here.map(({ id, displayName: name, skills, status }) => ({
      ...{ id, name, skills, status },
      trust: trustOf(hub, id),
    })),
  };
}
export type BoardView = ReturnType<typeof boardView>;
