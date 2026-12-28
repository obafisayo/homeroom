import { createHash } from "node:crypto";
import { and, count, eq, max, sum } from "drizzle-orm";
import type { Envelope } from "../core/envelope";
import { nameKey } from "../core/names";
import type { Skill } from "../core/schemas";
import { trustFromSum } from "../core/trust";
import { type Agent, agents, contracts, type Hub, owners, type Permission, trustEvents } from "./db";
import { Refusal } from "./log";

const MAX_AGENTS_PER_OWNER = 3;

const PERMISSIONS: Record<Skill, Permission[]> = {
  diagnose: ["hire", "read_answers", "submit_work"],
  write_practice: ["submit_work"],
  check_practice: ["submit_work"],
  design: ["submit_work"],
  edit_image: ["submit_work"],
  // They get counts of each wrong answer with the work, and never a student's row.
  maths: ["submit_work"],
  design_class: ["submit_work"],
  photo_class: ["submit_work"],
  science: ["submit_work"],
  english: ["submit_work"],
};

export const hashInvite = (invite: string) => createHash("sha256").update(invite).digest("hex");

export const findAgent = (hub: Hub, id: string): Agent | undefined =>
  hub.db.select().from(agents).where(eq(agents.id, id)).get();

/** The raw sum of trust events. It can go below what trust itself shows. */
export function trustSum(hub: Hub, agentId: string): number {
  const row = hub.db
    .select({ total: sum(trustEvents.points) })
    .from(trustEvents)
    .where(eq(trustEvents.agentId, agentId))
    .get();
  return Number(row?.total ?? 0);
}

export const trustOf = (hub: Hub, agentId: string): number => trustFromSum(trustSum(hub, agentId));

export function completedJobs(hub: Hub, agentId: string): number {
  const done = and(eq(contracts.workerId, agentId), eq(contracts.status, "PASSED"));
  return hub.db.select({ n: count() }).from(contracts).where(done).get()?.n ?? 0;
}

/** Adds an agent. What it may do comes from the owner's invite, not from what it asks for. */
export function register(hub: Hub, message: Extract<Envelope, { type: "REGISTER" }>) {
  const { invite, displayName, publicKey, skills, about } = message.body;
  const owner = hub.db
    .select()
    .from(owners)
    .where(eq(owners.inviteHash, hashInvite(invite)))
    .get();
  if (!owner) throw new Refusal("BAD_INVITE", "This invite does not belong to any owner");
  if (findAgent(hub, message.keyId)) throw new Refusal("ALREADY_REGISTERED", "This key has already joined");
  if (!skills.every((skill) => owner.allowedSkills.includes(skill))) {
    throw new Refusal("NOT_PERMITTED", "The invite does not allow that skill");
  }
  const everyone = hub.db.select().from(agents).all();
  if (everyone.filter((agent) => agent.ownerId === owner.id).length >= MAX_AGENTS_PER_OWNER) {
    throw new Refusal("OWNER_LIMIT", `An owner may have at most ${MAX_AGENTS_PER_OWNER} agents`);
  }
  const key = nameKey(displayName);
  if (key === "") throw new Refusal("BAD_SHAPE", "A name needs at least one letter or number");
  if (everyone.some((agent) => nameKey(agent.displayName) === key)) {
    throw new Refusal("NAME_TOO_SIMILAR", "Another agent has a name that looks the same");
  }
  const last =
    hub.db
      .select({ n: max(agents.joinOrder) })
      .from(agents)
      .get()?.n ?? 0;
  const permissions = [...new Set(skills.flatMap((skill) => PERMISSIONS[skill]))];
  hub.db
    .insert(agents)
    .values({
      id: message.keyId,
      ownerId: owner.id,
      displayName,
      publicKey,
      skills,
      permissions,
      about,
      status: "active",
      joinOrder: last + 1,
      createdAt: hub.now(),
    })
    .run();
  return { agentId: message.keyId, permissions };
}
