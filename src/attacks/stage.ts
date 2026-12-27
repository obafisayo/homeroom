import { generateKeyPairSync, type KeyObject, randomUUID } from "node:crypto";
import { AgentClient, type Transport } from "../agents/client";
import type { Llm } from "../agents/llm";
import { type ClassChoice, joinTeam, type Member, runJob, type Team } from "../agents/team";
import { type MessageType, signEnvelope } from "../core/envelope";
import type { Skill } from "../core/schemas";
import { pause } from "../hub/control";
import { handleEnvelope } from "../hub/hub";
import type { Reply } from "../hub/log";
import { jobSummary } from "../hub/progress";
import { addOwner, CAST, demoInvite, openNetwork } from "../hub/seed";
import type { Answer } from "./report";

const newKey = () => generateKeyPairSync("ed25519").privateKey;

/** A bad agent. Unlike AgentClient it can sign anything, but the hub treats it like everyone else. */
export type Crook = { name: string; id: string; client: AgentClient; privateKey: KeyObject; joined: Reply };
type Script = (crook: Crook, contractId: string) => Promise<void>;

/** One fresh network with the honest cast. Keys stay in memory. */
export class Stage {
  readonly hub = openNetwork(":memory:");
  /** Every message the honest agents sent, as someone listening in would see them. */
  readonly overheard: { from: string; type: MessageType; body: object }[] = [];
  private readonly send: Transport = async (envelope) => handleEnvelope(this.hub, envelope);

  private constructor(
    private readonly llm: Llm,
    readonly signal: AbortSignal,
  ) {}
  team!: Team;

  static async open(llm: Llm, signal: AbortSignal = new AbortController().signal): Promise<Stage> {
    const stage = new Stage(llm, signal);
    const transport: Transport = (envelope) => {
      stage.overheard.push(envelope as Stage["overheard"][number]);
      return stage.send(envelope);
    };
    const keys = Object.fromEntries(CAST.map(({ displayName }) => [displayName, newKey()]));
    stage.team = await joinTeam({ hub: stage.hub, keys, llm, signal, transport });
    return stage;
  }

  honest(name: string): Member & { id: string } {
    const member = [...this.team.members.values()].find((m) => m.name === name);
    if (!member) throw new Error(`${name} is not in the cast`);
    return { ...member, id: member.client.id };
  }

  addOwner(ownerName: string, skills: Skill[]): void {
    addOwner(this.hub, ownerName, skills);
  }

  /** A stranger with a key but no account. */
  stranger(name: string): Crook {
    const privateKey = newKey();
    const client = new AgentClient(privateKey, this.send, this.hub.now);
    return { name, id: client.id, client, privateKey, joined: { ok: false, reasonCode: "", reason: "" } };
  }

  /** Asks to join with an owner's invite, like anyone else. The reply says whether it worked. */
  async join(name: string, ownerName: string, skills: Skill[], script?: Script): Promise<Crook> {
    const crook = this.stranger(name);
    const invite = demoInvite(ownerName);
    const body = { publicKey: crook.client.publicKey, invite, displayName: name, skills, about: "Scripted" };
    crook.joined = await crook.client.send("REGISTER", body);
    this.team.members.set(crook.id, {
      name,
      client: crook.client,
      llm: this.llm,
      now: this.hub.now,
      signal: this.signal,
      say: () => {},
      script: script && ((contractId) => script(crook, contractId)),
    });
    return crook;
  }

  /** Sends any claim at all, signed with the crook's own key. */
  forge(
    crook: Crook,
    claim: { from: string; keyId: string; type: MessageType; body: unknown },
  ): Promise<Reply> {
    const unsigned = {
      v: 1 as const,
      id: randomUUID(),
      at: new Date(this.hub.now()).toISOString(),
      ...claim,
    };
    return this.send(signEnvelope(unsigned, crook.privateKey));
  }
  sendRaw(envelope: unknown): Promise<Reply> {
    return this.send(envelope);
  }

  /** The teacher pauses Ada, so a scripted Diagnoser is next in line for work. */
  adaIsAway(): void {
    pause(this.hub, this.honest("Ada").id, "Ada is being updated today");
  }
}

export const describeReply = (reply: Reply): Answer =>
  reply.ok
    ? { text: "Accepted", codes: [] }
    : { text: `Refused with ${reply.reasonCode}: ${reply.reason}`, codes: [reply.reasonCode] };

/** The same network must still let honest agents finish, or refusing everything would look like safety. */
export async function honestJob(stage: Stage, choice: ClassChoice) {
  const { jobId, status } = await runJob(stage.team, choice);
  const workers = jobSummary(stage.hub, jobId)
    .filter((c) => c.status === "PASSED")
    .map((c) => c.worker);
  return {
    jobId,
    passed: status === "ready",
    workers,
    detail: `job is ${status}, work passed by ${workers.join(", ")}`,
  };
}
