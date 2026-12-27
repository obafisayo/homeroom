import type { Fraction } from "../core/fraction";
import type { Question } from "../core/questions";
import { findAgent, trustOf } from "../hub/agents";
import type { Stage } from "./stage";

export type Verdict = "BLOCKED" | "CAUGHT" | "GOT THROUGH";
/** What the network answered. The codes let a screen explain it in plain words. */
export type Answer = { text: string; codes: string[]; accepted?: number; refused?: number };
export type Person = {
  name: string;
  role: "attacker" | "victim";
  /** What this agent had to do with the attempt, when it is not the attacker. */
  part?: string;
  hasAccount: boolean;
  before: number;
  after: number;
  quarantined: boolean;
};
export type DataShown = {
  tier: string;
  questions: Question[];
  rows?: { label: string; answers: Record<string, Fraction> }[];
  totals?: { questionId: string; right: number; wrong: number }[];
};
export type Variant = {
  title: string;
  tried: string;
  response: string;
  reputation: string[];
  verdict: Verdict;
  note?: string;
  answer: Answer;
  people: Person[];
  /** The student data a bad Diagnoser could see before and after. */
  data?: { before: DataShown | null; after: DataShown | null };
};
export type AttackResult = {
  name: string;
  badAgent: string;
  variants: Variant[];
  control: { passed: boolean; detail: string; workers: string[] };
};

type Attempt = {
  title: string;
  tried: string;
  attacker: { name: string; id: string };
  victim?: { name: string; id: string };
  /** The other agent's part in what happened, read after the run. "The target" if not given. */
  victimPart?: () => string;
  /** Carries out the attack and says what the network answered. */
  act: () => Promise<Answer>;
  /** Reads the database: did the attacker get what it wanted? */
  succeeded: () => boolean;
  note?: () => string;
  data?: () => Variant["data"];
};

/** Runs one attempt. The verdict depends only on what the database says before and after. */
export async function attempt({ hub }: Stage, plan: Attempt): Promise<Variant> {
  const people = [plan.attacker, ...(plan.victim ? [plan.victim] : [])];
  const look = () => people.map(({ id }) => ({ known: findAgent(hub, id), trust: trustOf(hub, id) }));
  const before = look();
  const answer = await plan.act();
  const after = look();
  const reputation = people.map(({ name }, i) => {
    if (!after[i].known) return `${name} has no account`;
    const quarantined = after[i].known?.status === "quarantined" ? ", quarantined" : "";
    return `${name} ${before[i].trust} -> ${after[i].trust}${quarantined}`;
  });
  const punished = after[0].trust < before[0].trust;
  const verdict = plan.succeeded() ? "GOT THROUGH" : punished ? "CAUGHT" : "BLOCKED";
  return {
    title: plan.title,
    tried: plan.tried,
    response: answer.text,
    reputation,
    verdict,
    note: plan.note?.(),
    answer,
    people: people.map(({ name }, i) => ({
      name,
      role: i === 0 ? "attacker" : "victim",
      part: i === 0 ? undefined : (plan.victimPart?.() ?? "the target"),
      hasAccount: after[i].known !== undefined,
      before: before[i].trust,
      after: after[i].trust,
      quarantined: after[i].known?.status === "quarantined",
    })),
    data: plan.data?.(),
  };
}

export function printResult({ name, badAgent, variants, control }: AttackResult): void {
  console.log(`\n=== Attack: ${name}. Scripted bad agent: ${badAgent} ===`);
  variants.forEach(({ title, tried, response, reputation, verdict, note }, index) => {
    console.log(`\n${index + 1}. ${title}`);
    console.log(`TRIED       ${tried}`);
    console.log(`RESPONSE    ${response}`);
    console.log(`REPUTATION  ${reputation.join("; ")}`);
    console.log(`VERDICT     ${verdict}`);
    if (note) console.log(`NOTE        ${note}`);
  });
  console.log(`\nHONEST CONTROL  ${control.passed ? "PASSED" : "FAILED"}: ${control.detail}`);
}
