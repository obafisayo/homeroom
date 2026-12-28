import { asc, eq } from "drizzle-orm";
import { dataTier, HIRE_LINE, OWNER_CAP, START_TRUST, trustFromSum } from "../core/trust";
import { trustOf } from "./agents";
import { openContracts } from "./contracts";
import { type Agent, agents, type Contract, contracts, type Hub, jobs, owners, trustEvents } from "./db";
import { isStopped } from "./log";
import { jobName, trustReason } from "./reasons";

const findContract = (hub: Hub, id: string) =>
  hub.db.select().from(contracts).where(eq(contracts.id, id)).get();
/** What the work was for: its number, and what people call it. */
const jobOf = (hub: Hub, contract: Contract) => {
  const job = hub.db.select().from(jobs).where(eq(jobs.id, contract.jobId)).get();
  return { classNumber: job?.classSeed ?? 0, about: job ? jobName(job) : "a class" };
};

/** Every trust change with the running total, worked out from the events in order. */
function historyOf(hub: Hub, agentId: string) {
  let total = 0;
  const all = hub.db
    .select()
    .from(trustEvents)
    .where(eq(trustEvents.agentId, agentId))
    .orderBy(asc(trustEvents.id));
  return all.all().map(({ id, points, reasonCode, contractId, createdAt }) => {
    total += points;
    const contract = contractId ? findContract(hub, contractId) : undefined;
    return {
      id,
      at: createdAt,
      points,
      trust: trustFromSum(total),
      reason: trustReason(reasonCode, points, OWNER_CAP),
      job: contract ? { ...jobOf(hub, contract), skill: contract.skill } : null,
    };
  });
}

/** What GET_DATA would answer at this moment, and the rule that decides it. */
function studentData(hub: Hub, agent: Agent, trust: number, work: Contract | undefined) {
  const allowed = dataTier(trust);
  const nothing = (why: string) => ({ sees: "none" as const, why });
  if (!agent.permissions.includes("read_answers")) return nothing("Its work does not need student answers.");
  if (isStopped(hub)) return nothing("Everything is stopped.");
  if (agent.status === "paused") return nothing("A person paused it.");
  if (agent.status === "quarantined") return nothing("It is in quarantine.");
  if (allowed === "none") return nothing(`Its trust is ${trust}, which is too low.`);
  const later = allowed === "rows" ? "student rows with names hidden" : "class totals only";
  if (work?.skill !== "diagnose" || work.status !== "ACCEPTED")
    return nothing(`It has no open work that needs answers. With trust of ${trust}, it would see ${later}.`);
  const line = allowed === "rows" ? `${HIRE_LINE} or more` : `below ${HIRE_LINE}`;
  return { sees: allowed, why: `It is working on ${jobOf(hub, work).about}, and its trust is ${line}.` };
}

/** One row for each agent, in joining order. */
export function networkView(hub: Hub) {
  const ownerNames = new Map(
    hub.db
      .select()
      .from(owners)
      .all()
      .map((owner) => [owner.id, owner.name]),
  );
  const open = openContracts(hub);
  return hub.db
    .select()
    .from(agents)
    .orderBy(asc(agents.joinOrder))
    .all()
    .map((agent) => {
      const trust = trustOf(hub, agent.id);
      const work = open.find((contract) => contract.workerId === agent.id);
      return {
        id: agent.id,
        name: agent.displayName,
        owner: ownerNames.get(agent.ownerId) ?? "",
        about: agent.about,
        status: agent.status,
        skills: agent.skills,
        permissions: agent.permissions,
        trust,
        canBeHired: agent.status === "active" && trust >= HIRE_LINE,
        canBeReset: agent.status === "quarantined" || trust < HIRE_LINE,
        workingOn: work
          ? { ...jobOf(hub, work), skill: work.skill, handedIn: work.status === "SUBMITTED" }
          : null,
        data: studentData(hub, agent, trust, work),
        startTrust: START_TRUST,
        history: historyOf(hub, agent.id),
      };
    });
}
export type NetworkAgent = ReturnType<typeof networkView>[number];
