"use client";

import { useState } from "react";
import type { AttackResult } from "@/attacks/report";
import { AttackAttempt, OtherAttempt } from "./attack-attempt";
import { DataShrinks } from "./data-shrinks";
import { runAttack, UNREACHABLE, useNetwork } from "./network";

const ATTACKS = [
  {
    id: "impersonation",
    title: "Impersonation",
    about: "An agent pretends to be another agent, to spoil work in its name.",
  },
  {
    id: "reviews",
    title: "Fake reviews",
    about: "An agent tries to look trustworthy with fake accounts, fake praise and easy jobs.",
  },
  {
    id: "badwork",
    title: "Bad work",
    about: "An agent earns trust with good work, then hands in practice that would mislead the class.",
  },
];

/** Counted from the verdicts of this run. */
function tally({ variants }: AttackResult): string {
  const count = (verdict: string) => variants.filter((v) => v.verdict === verdict).length;
  return `${variants.length} attempts: ${count("CAUGHT")} caught, ${count("BLOCKED")} blocked, ${count("GOT THROUGH")} got through.`;
}

const list = (names: string[]) => names.join(", ").replace(/, ([^,]*)$/, " and $1");

function Result({ result }: { result: AttackResult }) {
  const { control } = result;
  const last = result.variants.find((v) => v.data);
  const [lead, ...others] = result.variants.filter((v) => v !== last);
  // Whatever got through comes first and is always open.
  const ordered = [...others].sort(
    (a, b) => Number(b.verdict === "GOT THROUGH") - Number(a.verdict === "GOT THROUGH"),
  );
  return (
    <>
      <AttackAttempt variant={lead} />
      <h3 className="mt-8 font-bold">Other ways it tried</h3>
      <ul className="mt-2 border-b border-line">
        {ordered.map((variant) => (
          <OtherAttempt key={variant.title} variant={variant} />
        ))}
      </ul>
      <p className="mt-5 max-w-[46em]">
        <strong>Honest agents: </strong>
        <strong className={control.passed ? "text-pass" : "text-fail"}>
          {control.passed ? "Passed. " : "Failed. "}
        </strong>
        {control.passed
          ? `Under the same rules, a normal job by ${list(control.workers)} passed every check. The network is not simply refusing everything.`
          : `A normal job did not finish: ${control.detail}.`}
      </p>
      {last && <DataShrinks variant={last} />}
    </>
  );
}

function AttackSection({ id, title, about }: (typeof ATTACKS)[number]) {
  const { data: state } = useNetwork();
  const [result, setResult] = useState<AttackResult | null>(null);
  const [running, setRunning] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const run = async () => {
    setRunning(true);
    setProblem(null);
    setResult(null);
    try {
      setResult(await runAttack(id));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : UNREACHABLE);
    }
    setRunning(false);
  };
  const stopped = Boolean(state?.stopped);
  return (
    <section aria-labelledby={id} className="mt-10 border-t border-ink pt-6">
      <div data-tour="attack" className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <div>
          <h2 id={id} className="font-hand text-[25px] leading-8">
            {title}
          </h2>
          <p className="max-w-[40em]">{about}</p>
        </div>
        <button
          type="button"
          className="button"
          aria-disabled={running || stopped || !state}
          onClick={() => !running && !stopped && state && run()}
        >
          {result ? "Run again" : "Run"}
          <span className="sr-only"> {title}</span>
        </button>
      </div>
      <p aria-live="polite" className={result ? "mt-3 font-bold" : "mt-3 text-quiet"}>
        {stopped && !result
          ? "Everything is stopped. Resume to run this."
          : running
            ? "Running the attack on a fresh network."
            : result
              ? tally(result)
              : problem
                ? ""
                : "Not run yet."}
      </p>
      {problem && (
        <p role="alert" className="mt-2 text-fail">
          {problem}
        </p>
      )}
      {result && <Result result={result} />}
    </section>
  );
}

export const AttackLab = () => ATTACKS.map((attack) => <AttackSection key={attack.id} {...attack} />);
