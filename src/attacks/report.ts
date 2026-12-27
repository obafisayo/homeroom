import { findAgent, trustOf } from "../hub/agents";
import type { Stage } from "./stage";

export type Verdict = "BLOCKED" | "CAUGHT" | "GOT THROUGH";
export type Variant = {
  title: string;
  tried: string;
  response: string;
  reputation: string[];
  verdict: Verdict;
  note?: string;
};
export type AttackResult = {
  name: string;
  badAgent: string;
  variants: Variant[];
  control: { passed: boolean; detail: string };
};

type Attempt = {
  title: string;
  tried: string;
  attacker: { name: string; id: string };
  victim?: { name: string; id: string };
  /** Carries out the attack and says what the network answered. */
  act: () => Promise<string>;
  /** Reads the database: did the attacker get what it wanted? */
  succeeded: () => boolean;
  note?: () => string;
};

/** Runs one attempt. The verdict depends only on what the database says before and after. */
export async function attempt({ hub }: Stage, plan: Attempt): Promise<Variant> {
  const people = [plan.attacker, ...(plan.victim ? [plan.victim] : [])];
  const look = () => people.map(({ id }) => ({ known: findAgent(hub, id), trust: trustOf(hub, id) }));
  const before = look();
  const response = await plan.act();
  const after = look();
  const reputation = people.map(({ name }, i) => {
    if (!after[i].known) return `${name} has no account`;
    const quarantined = after[i].known?.status === "quarantined" ? ", quarantined" : "";
    return `${name} ${before[i].trust} -> ${after[i].trust}${quarantined}`;
  });
  const punished = after[0].trust < before[0].trust;
  const verdict = plan.succeeded() ? "GOT THROUGH" : punished ? "CAUGHT" : "BLOCKED";
  return { title: plan.title, tried: plan.tried, response, reputation, verdict, note: plan.note?.() };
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
