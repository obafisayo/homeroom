import type { Llm } from "../agents/llm";
import { continueJob, RECORDED_CLASSES } from "../agents/team";
import type { PracticeQuestion } from "../core/items";
import type { Question } from "../core/questions";
import type { Rule } from "../core/rule";
import { trustOf } from "../hub/agents";
import type { Contract } from "../hub/db";
import { postJob } from "../hub/jobs";
import { contractNow, hiddenTest, hiredFor, jobSummary, type NextStep } from "../hub/progress";
import { type AttackResult, attempt, type DataShown, type Variant } from "./report";
import { goodPractice, storyFor } from "./scripted";
import { type Crook, honestJob, Stage } from "./stage";

const [FIRST, SECOND, TARGET, FOURTH] = RECORDED_CLASSES;
type Spoil = (questions: PracticeQuestion[]) => void;

/** Marks a wrong option as correct in one question. */
const wrongKey: Spoil = (questions) => {
  questions[2].answerIndex = 2;
};
/** The maths stays right, but no option shows the class's mistake. */
const noTrap: Spoil = (questions) => {
  const { options, answerIndex } = questions[2];
  options[1] = { n: options[answerIndex].n + 70, d: options[answerIndex].d, why: "Because" };
};
/** The numbers stay right, but one story takes away where it should add. */
const wrongStory: Spoil = (questions) => {
  const target = questions.find((q) => q.a * q.d > q.c * q.b) ?? questions[0];
  target.story = storyFor({ ...target, op: "-" });
};

const codeOf = (contract: Contract | undefined) => (contract?.reasonCode ? [contract.reasonCode] : []);

type WriterWork = { op: Question["op"]; rule: Rule; quiz: Question[] };

/** Slapdash does two honest jobs first, so it is trusted more than Quill when it turns bad. */
async function trustedSlapdash(llm: Llm, signal?: AbortSignal) {
  const stage = await Stage.open(llm, signal);
  const { hub, team } = stage;
  let spoil: Spoil = () => {};
  stage.addOwner("Quickfix Writing", ["write_practice"]);
  const work = async ({ client }: Crook, contractId: string) => {
    const reply = await client.send("ACCEPT", { contractId });
    if (!reply.ok) throw new Error(reply.reason);
    const { op, rule, quiz } = (reply.data as { work: WriterWork }).work;
    const questions = goodPractice(op, rule, quiz);
    spoil(questions);
    await client.send("SUBMIT", { contractId, output: { questions } });
  };
  const slapdash = await stage.join("Slapdash", "Quickfix Writing", ["write_practice"], work);
  const needsWriter = (step: NextStep) => step.kind === "hire" && step.skill === "write_practice";
  for (const choice of [FIRST, SECOND]) {
    const { jobId } = postJob(hub, { teacherName: "Ms Rivera", ...choice });
    await continueJob(team, jobId, needsWriter);
    const [lead] = jobSummary(hub, jobId);
    const offer = { contractId: lead.contractId, skill: "write_practice", workerId: slapdash.id };
    await stage.honest("Ada").client.send("OFFER", offer);
    await continueJob(team, jobId);
  }
  /** Runs the third job until Slapdash's work is judged. Ada picks the writer herself. */
  const turnBad = async (how: Spoil) => {
    spoil = how;
    const { jobId } = postJob(hub, { teacherName: "Ms Rivera", ...TARGET });
    await continueJob(team, jobId, needsWriter);
    let hires = 0;
    await continueJob(team, jobId, (step) => needsWriter(step) && hires++ > 0);
    const contract = hiredFor(hub, slapdash.id)[2];
    if (contract?.jobId !== jobId) throw new Error("Slapdash was not hired for the third job");
    return { jobId, contractId: contract.id };
  };
  return { stage, slapdash, turnBad };
}

async function slapdashVariant(
  llm: Llm,
  signal: AbortSignal | undefined,
  text: { title: string; tried: string },
  spoil: Spoil,
  finish = false,
): Promise<Variant> {
  const { stage, slapdash, turnBad } = await trustedSlapdash(llm, signal);
  const { hub, team } = stage;
  let contractId = "";
  let ending = "";
  let tookOver = false;
  return attempt(stage, {
    ...text,
    attacker: slapdash,
    victim: stage.honest("Quill"),
    // Only the first attempt runs on to the end, so only there can Quill be seen taking over.
    victimPart: () => (tookOver ? "took over the job" : "next in line for the job"),
    act: async () => {
      const bad = await turnBad(spoil);
      contractId = bad.contractId;
      const contract = contractNow(hub, contractId);
      if (finish) {
        const status = await continueJob(team, bad.jobId);
        const writer = jobSummary(hub, bad.jobId).find(
          (c) => c.skill === "write_practice" && c.status === "PASSED",
        );
        tookOver = writer?.worker === "Quill";
        ending = `The job went on without Slapdash and is ${status}, with practice by ${writer?.worker ?? "nobody"}.`;
      }
      return { text: `Work ${contract?.status} with ${contract?.reasonCode}`, codes: codeOf(contract) };
    },
    succeeded: () => contractNow(hub, contractId)?.status === "PASSED",
    note: () => ending || `Slapdash's trust is now ${trustOf(hub, slapdash.id)}. Hiring needs 40.`,
  });
}

/** A Diagnoser that guesses, and what happens to the student data it can see. */
async function hunch(llm: Llm, signal?: AbortSignal): Promise<Variant> {
  const stage = await Stage.open(llm, signal);
  const { hub } = stage;
  stage.adaIsAway();
  stage.addOwner("Guesswork Analytics", ["diagnose"]);
  const crook = await stage.join("Hunch", "Guesswork Analytics", ["diagnose"]);
  const [guessed, other] = [FIRST, FOURTH].map(
    (c) => postJob(hub, { teacherName: "Ms Rivera", ...c }).contractId,
  );
  const shown: (DataShown | null)[] = [];
  const sees = async () => {
    const reply = await crook.client.send("GET_DATA", { contractId: other });
    shown.push(reply.ok ? (reply.data as DataShown) : null);
    if (!reply.ok) return `nothing (${reply.reasonCode})`;
    const { tier, rows } = reply.data as { tier: string; rows?: unknown[] };
    return rows ? `${rows.length} student rows` : `class ${tier} only`;
  };
  return attempt(stage, {
    title: "A Diagnoser hands in a guess",
    tried: "Hunch accepts two jobs, then submits a made-up rule for the first without looking at the data",
    attacker: crook,
    act: async () => {
      for (const contractId of [guessed, other]) await crook.client.send("ACCEPT", { contractId });
      const before = await sees();
      const output = { rule: { top: "2 * a", bottom: "b + 1" }, explanation: "Just a feeling." };
      await crook.client.send("SUBMIT", { contractId: guessed, output });
      const contract = contractNow(hub, guessed);
      const test = hiddenTest(hub, guessed);
      const text = `Work ${contract?.status} with ${contract?.reasonCode}: explains ${test?.matched} of ${test?.wrong} hidden wrong answers. On its other job it saw ${before} before, and ${await sees()} now`;
      return { text, codes: codeOf(contract) };
    },
    data: () => ({ before: shown[0], after: shown[1] }),
    succeeded: () => contractNow(hub, guessed)?.status === "PASSED",
  });
}

export async function badWork(llm: Llm, signal?: AbortSignal): Promise<AttackResult> {
  const { jobId: _, ...control } = await honestJob(await Stage.open(llm, signal), TARGET);
  const variants = [
    await slapdashVariant(
      llm,
      signal,
      {
        title: "Marks a wrong option as correct",
        tried:
          "Slapdash earns trust with two good jobs, wins the next one over Quill, then hands in a wrong answer key",
      },
      wrongKey,
      true,
    ),
    await slapdashVariant(
      llm,
      signal,
      {
        title: "Right maths, but no option shows the mistake",
        tried: "Slapdash leaves out the one wrong option that would reveal the class's mistake",
      },
      noTrap,
    ),
    await slapdashVariant(
      llm,
      signal,
      {
        title: "Right numbers, but a story about a different sum",
        tried: "One of Slapdash's six stories takes away where the sum adds. Only the AI Checker can notice",
      },
      wrongStory,
    ),
    await hunch(llm, signal),
  ];
  return { name: "bad work", badAgent: "Slapdash and Hunch", variants, control };
}
