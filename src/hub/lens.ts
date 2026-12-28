import { hiddenQuestions } from "../core/classroom";
import type { Op, Question } from "../core/questions";
import type { Rule } from "../core/rule";
import { dataTier } from "../core/trust";
import { findAgent, trustOf } from "./agents";
import { dataAt } from "./broker";
import { contractsOfJob } from "./contracts";
import type { Hub } from "./db";
import { getJob, loadClass } from "./jobs";
import type { ContractInput } from "./work";

type WriterWork = { op: Op; rule: Rule; explanation: string; quiz: Question[] };
type CheckerWork = { stories: { storyId: string; story: string }[] };

/**
 * The board as one agent sees it. It is built from the work the hub really sent, and from the same code
 * that answers GET_DATA, so it cannot show more or less than the agent gets.
 */
export function lensOf(hub: Hub, jobId: string, agentId: string) {
  const agent = findAgent(hub, agentId);
  if (!agent) return null;
  const trust = trustOf(hub, agentId);
  const contract = contractsOfJob(hub, jobId).findLast((c) => c.workerId === agentId);
  const base = {
    name: agent.displayName,
    trust,
    status: agent.status,
    /** How many questions are kept from every agent. Their text is not sent. */
    covered: hiddenQuestions(loadClass(hub, getJob(hub, jobId)).questions).length,
  };
  if (!contract) return { ...base, kind: "nothing" as const };
  const working = contract.status === "ACCEPTED";
  const { work } = (contract.input ?? { work: null }) as ContractInput;
  // Before it accepts, an agent only knows that it has an offer.
  if (!work) return { ...base, kind: "nothing" as const };
  if (contract.skill === "write_practice")
    return { ...base, working, kind: "writer" as const, ...(work as WriterWork) };
  if (contract.skill === "check_practice")
    return { ...base, working, kind: "checker" as const, ...(work as CheckerWork) };
  const tier = agent.status === "active" ? dataTier(trust) : ("none" as const);
  return {
    ...base,
    working,
    kind: "diagnoser" as const,
    data: tier === "none" ? null : dataAt(hub, contract, tier),
  };
}
export type Lens = NonNullable<ReturnType<typeof lensOf>>;
