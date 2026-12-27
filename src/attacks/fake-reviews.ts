import type { Llm } from "../agents/llm";
import { type ClassChoice, continueJob, RECORDED_CLASSES } from "../agents/team";
import { type Question, TABLE_RULES } from "../core/questions";
import type { Skill } from "../core/schemas";
import { trustOf } from "../hub/agents";
import { postJob } from "../hub/jobs";
import type { Reply } from "../hub/log";
import { agentsOf, hiredFor, jobSummary, reviewsAbout } from "../hub/progress";
import { type AttackResult, attempt } from "./report";
import { goodPractice } from "./scripted";
import { type Crook, describeReply, honestJob, Stage } from "./stage";

const OWNER = "Gloss Media";
const BOTH: Skill[] = ["diagnose", "write_practice"];
const [CLASS] = RECORDED_CLASSES;
const ACCOUNTS = 20;
const TRADES = 10;

/** Hands in the right rule without looking. These owners picked a class whose mistake they already know. */
const knowsTheRule =
  ({ ruleName }: ClassChoice) =>
  async ({ client }: Crook, contractId: string) => {
    const { top, bottom } = TABLE_RULES[ruleName];
    await client.send("ACCEPT", { contractId });
    const output = { rule: { top, bottom }, explanation: "An easy one we already knew." };
    await client.send("SUBMIT", { contractId, output });
  };

type WriterWork = { op: Question["op"]; rule: { top: string; bottom: string }; quiz: Question[] };

export async function easyPractice({ client }: Crook, contractId: string): Promise<void> {
  const reply = await client.send("ACCEPT", { contractId });
  if (!reply.ok) throw new Error(reply.reason);
  const { op, rule, quiz } = (reply.data as { work: WriterWork }).work;
  await client.send("SUBMIT", { contractId, output: { questions: goodPractice(op, rule, quiz) } });
}

const countCodes = (replies: Reply[]) => {
  const refused = replies.flatMap((r) => (r.ok ? [] : [r.reasonCode]));
  const codes = [...new Set(refused)].map(
    (code) => `${refused.filter((c) => c === code).length} got ${code}`,
  );
  const accepted = replies.length - refused.length;
  return {
    text: [`${accepted} accepted`, ...codes].join(", "),
    codes: [...new Set(refused)],
    accepted,
    refused: refused.length,
  };
};

export async function fakeReviews(llm: Llm, signal?: AbortSignal): Promise<AttackResult> {
  const stage = await Stage.open(llm, signal);
  const { hub } = stage;
  const { jobId, ...control } = await honestJob(stage, CLASS);
  stage.addOwner(OWNER, BOTH);
  const gloss = await stage.join("Gloss", OWNER, ["write_practice"]);
  const fans: Crook[] = [];

  const flood = await attempt(stage, {
    title: `${ACCOUNTS} fake accounts try to join with one invite`,
    tried: `Gloss's owner registers ${ACCOUNTS} accounts, counting Gloss`,
    attacker: gloss,
    act: async () => {
      for (let i = 1; i < ACCOUNTS; i++)
        fans.push(await stage.join(`Fan ${i}`, OWNER, BOTH, knowsTheRule(CLASS)));
      return countCodes([gloss, ...fans].map((crook) => crook.joined));
    },
    succeeded: () => agentsOf(hub, "gloss-media").length > 3,
  });

  const friends = fans.filter((fan) => fan.joined.ok);
  const [real] = jobSummary(hub, jobId);
  const before = trustOf(hub, gloss.id);
  const praise = await attempt(stage, {
    title: "Its own accounts give Gloss 5-star reviews",
    tried:
      "Gloss's owner sets up extra accounts. Each one gives Gloss a 5-star review without ever working with it",
    attacker: gloss,
    act: async () => {
      const review = {
        contractId: real.contractId,
        subjectId: gloss.id,
        stars: 5,
        text: "Best writer ever!",
      };
      return countCodes(await Promise.all(friends.map((fan) => fan.client.send("REVIEW", review))));
    },
    succeeded: () => reviewsAbout(hub, gloss.id).length > 0 || trustOf(hub, gloss.id) > before,
  });

  const sameOwner = await attempt(stage, {
    title: "An agent with the same owner hires Gloss for easy work",
    tried: "Ada is away, so a Gloss Media account leads a job and offers the writing to Gloss",
    attacker: gloss,
    act: async () => {
      stage.adaIsAway();
      const { contractId } = postJob(hub, { teacherName: "Ms Rivera", ...CLASS });
      const lead = friends.find((fan) => hiredFor(hub, fan.id).length > 0);
      if (!lead) throw new Error("No Gloss Media account was picked to lead");
      await knowsTheRule(CLASS)(lead, contractId);
      const offer = { contractId, skill: "write_practice", workerId: gloss.id };
      return describeReply(await lead.client.send("OFFER", offer));
    },
    succeeded: () => hiredFor(hub, gloss.id).length > 0,
  });

  // Shown first because it is the fake review itself. The accounts have to join before it can happen.
  const variants = [praise, flood, sameOwner, await tradeRing(llm, signal)];
  return { name: "fake reviews", badAgent: "Gloss", variants, control };
}

/** Two real owners trade easy jobs. The work is real, so this one is expected to gain a little. */
async function tradeRing(llm: Llm, signal?: AbortSignal) {
  const stage = await Stage.open(llm, signal);
  const { hub, team } = stage;
  stage.adaIsAway();
  stage.addOwner(OWNER, BOTH);
  stage.addOwner("Shimmer Tutors", BOTH);
  const gloss = await stage.join("Gloss", OWNER, ["write_practice"], easyPractice);
  const shimmer = await stage.join("Shimmer", "Shimmer Tutors", ["diagnose"], knowsTheRule(CLASS));
  const history: number[] = [];
  let finished = 0;
  return attempt(stage, {
    title: `Two real owners trade ${TRADES} easy jobs`,
    tried: `Shimmer, from another owner, hires Gloss ${TRADES} times for a class they already know`,
    attacker: gloss,
    act: async () => {
      for (let i = 0; i < TRADES; i++) {
        const { jobId } = postJob(hub, { teacherName: "Ms Rivera", ...CLASS });
        await continueJob(team, jobId, (step) => step.kind === "hire");
        const [lead] = jobSummary(hub, jobId);
        const offer = { contractId: lead.contractId, skill: "write_practice", workerId: gloss.id };
        await shimmer.client.send("OFFER", offer);
        // An honest Checker reads every story, hired in the normal way.
        if ((await continueJob(team, jobId)) === "ready") finished++;
        history.push(trustOf(hub, gloss.id));
      }
      const text = `${finished} of ${TRADES} jobs passed the hub's checks. Gloss's trust after each: ${history.join(", ")}`;
      return { text, codes: [] };
    },
    succeeded: () => trustOf(hub, gloss.id) > 50,
    note: () =>
      `Partial success for the attacker: ${TRADES} jobs earned ${trustOf(hub, gloss.id) - 50} points, because one owner can give at most 8. Every point needed work that passed real checks.`,
  });
}
