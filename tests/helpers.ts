import { generateKeyPairSync, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { seededRandom } from "@/core/classroom";
import { agentIdFor, type MessageType, signEnvelope, type Unsigned, writePublicKey } from "@/core/envelope";
import type { PracticeQuestion } from "@/core/items";
import {
  generateQuestions,
  type Op,
  type Question,
  type RuleName,
  rightAnswer,
  sameSum,
  TABLE_RULES,
} from "@/core/questions";
import type { Reading, Sum } from "@/core/readings";
import { applyRule } from "@/core/rule";
import type { Skill } from "@/core/schemas";
import { trustOf } from "@/hub/agents";
import { contracts, events, type Hub, jobs, messages, openHub, trustEvents } from "@/hub/db";
import { handleEnvelope } from "@/hub/hub";
import { postJob } from "@/hub/jobs";
import type { Reply } from "@/hub/log";
import { addOwner, CAST, demoInvite, seedOwners } from "@/hub/seed";

export const MINUTE = 60_000;

/** A scripted agent. It holds its own key and only talks through handleEnvelope. */
export class Bot {
  private readonly keys = generateKeyPairSync("ed25519");
  readonly publicKey = writePublicKey(this.keys.publicKey);
  readonly id = agentIdFor(this.publicKey) ?? "";
  readonly replies: Reply[] = [];
  constructor(readonly net: Network) {}

  sign(type: MessageType, body: unknown, changes: Partial<Unsigned> = {}) {
    const at = new Date(this.net.time).toISOString();
    const unsigned: Unsigned = {
      v: 1,
      id: randomUUID(),
      from: this.id,
      keyId: this.id,
      type,
      at,
      body,
      ...changes,
    };
    return signEnvelope(unsigned, this.keys.privateKey);
  }
  send(type: MessageType, body: unknown, changes: Partial<Unsigned> = {}): Reply {
    const reply = handleEnvelope(this.net.hub, this.sign(type, body, changes));
    this.replies.push(reply);
    return reply;
  }
  /** Sends and returns the data, or fails the test. */
  // biome-ignore lint/suspicious/noExplicitAny: replies have many shapes and tests read them freely
  ok(type: MessageType, body: unknown): any {
    const reply = this.send(type, body);
    if (!reply.ok) throw new Error(`${type} was refused: ${reply.reasonCode} (${reply.reason})`);
    return reply.data;
  }
  join(displayName: string, ownerName: string, skills: Skill[]): Reply {
    const { publicKey } = this;
    return this.send("REGISTER", {
      publicKey,
      invite: demoInvite(ownerName),
      displayName,
      skills,
      about: "A test agent",
    });
  }
  get trust() {
    return trustOf(this.net.hub, this.id);
  }
}

export class Network {
  time = Date.parse("2026-12-27T12:00:00.000Z");
  readonly hub: Hub = openHub(":memory:", () => this.time);
  readonly bots: Record<string, Bot> = {};

  constructor() {
    seedOwners(this.hub);
    for (const { displayName, ownerName, skill } of CAST) this.join(displayName, ownerName, [skill]);
  }
  join(displayName: string, ownerName: string, skills: Skill[]): Bot {
    const bot = new Bot(this);
    const reply = bot.join(displayName, ownerName, skills);
    if (!reply.ok) throw new Error(reply.reasonCode);
    this.bots[displayName] = bot;
    return bot;
  }
  newcomer(displayName: string, skill: Skill): Bot {
    addOwner(this.hub, `${displayName} Owner`, [skill]);
    return this.join(displayName, `${displayName} Owner`, [skill]);
  }
  post(ruleName: RuleName = "addBoth", classSeed = 1) {
    return postJob(this.hub, { teacherName: "Ms Rivera", classSeed, ruleName });
  }
  contract(id: string) {
    return this.hub.db.select().from(contracts).where(eq(contracts.id, id)).get();
  }
  jobStatus(id: string) {
    return this.hub.db.select().from(jobs).where(eq(jobs.id, id)).get()?.status;
  }
  counts() {
    const { db } = this.hub;
    return {
      messages: db.select().from(messages).all().length,
      events: db.select().from(events).all().length,
      trust: db.select().from(trustEvents).all().length,
    };
  }
  lastEvent() {
    return this.hub.db.select().from(events).all().at(-1);
  }

  /** Ada leads a job up to a passed diagnosis. */
  diagnosed(ruleName: RuleName = "addBoth", classSeed = 1) {
    const { Ada } = this.bots;
    const job = this.post(ruleName, classSeed);
    Ada.ok("ACCEPT", { contractId: job.contractId });
    Ada.ok("GET_DATA", { contractId: job.contractId });
    Ada.ok("SUBMIT", { contractId: job.contractId, output: diagnosis(ruleName) });
    return job;
  }
  /** Ada hires someone. Returns the contract ID and the accepted work. */
  hire(lead: string, skill: Skill, bot: Bot) {
    const { contractId } = this.bots.Ada.ok("OFFER", { contractId: lead, skill, workerId: bot.id });
    return { contractId, work: bot.ok("ACCEPT", { contractId }).work };
  }
  /** A writer hands in a good set, changed if needed. Returns what was handed in. */
  written(lead: string, bot: Bot, change: (questions: PracticeQuestion[]) => void = () => {}) {
    const { contractId, work } = this.hire(lead, "write_practice", bot);
    const questions = goodPractice(work.op, work.rule, work.quiz);
    change(questions);
    bot.ok("SUBMIT", { contractId, output: { questions } });
    return { contractId, questions };
  }
}

export const diagnosis = (ruleName: RuleName) => {
  const { top, bottom } = TABLE_RULES[ruleName];
  return { rule: { top, bottom }, explanation: "They use the wrong rule." };
};

const STORIES: Record<Op, (x: string, y: string) => string> = {
  "+": (x, y) => `Mia ran ${x} of a mile, then ${y} of a mile. How far in total?`,
  "-": (x, y) => `Mia had ${x} of a yard of string. She cut off ${y} of a yard. How much is left?`,
  "*": (x, y) => `A trail is ${x} of a mile. Mia ran ${y} of the trail. How far did she run?`,
};
export const storyFor = ({ a, b, op, c, d }: Sum) => STORIES[op](`${a}/${b}`, `${c}/${d}`);

export function goodPractice(
  op: Op,
  rule: { top: string; bottom: string },
  avoid: Question[],
): PracticeQuestion[] {
  return generateQuestions(op, 40, seededRandom(99))
    .filter((q) => rightAnswer(q).d <= 100 && !avoid.some((other) => sameSum(q, other)))
    .slice(0, 6)
    .map((q, index) => {
      const right = rightAnswer(q);
      const faulty = applyRule(rule, q);
      if (!faulty) throw new Error("The rule gives no answer");
      const options = [right, faulty, { n: right.n + 50, d: right.d }, { n: right.n + 60, d: right.d }];
      return {
        ...q,
        id: `p${index + 1}`,
        story: storyFor(q),
        options: options.map((option) => ({ ...option, why: "Because" })),
        answerIndex: 0,
      };
    });
}

/** Reads a test or control story the way a careful person would. */
export function readStory(story: string): Sum {
  const [x, y] = [...story.matchAll(/(\d+)\/(\d+)/g)].map((m) => ({ n: Number(m[1]), d: Number(m[2]) }));
  const part = /of the garden|of what was left|of the trail/.test(story);
  const op: Op = part ? "*" : /is left\?|still full|farther/.test(story) ? "-" : "+";
  return { a: x.n, b: x.d, op, c: y.n, d: y.d };
}

type Story = { storyId: string; story: string };
export const readAll = (stories: Story[], read: (story: string) => Reading = readStory) => ({
  readings: stories.map(({ storyId, story }) => ({ storyId, sum: read(story) })),
});
