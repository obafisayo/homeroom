"use client";

import { type FormEvent, useState } from "react";
import type { TriedRule } from "@/hub/try-rule";
import { RuleFraction, Sum } from "../fraction";
import { type State, send } from "../network";

const VERDICT = {
  PASSED: { word: "Passed", colour: "text-pass", edge: "border-pass" },
  FAILED: { word: "Not passed", colour: "text-fail", edge: "border-fail" },
  NOT_ENOUGH_EVIDENCE: { word: "Not enough wrong answers to tell", colour: "text-ink", edge: "border-ink" },
};
/** Teachers type the signs they know. The rule language has only * and -. */
const plain = (text: string) => text.replaceAll("\u00d7", "*").replaceAll("\u2212", "-").trim().toLowerCase();

/** The teacher's own idea of the mistake, tested by the same code that tests the agents. */
export function RulePanel({ job }: { job: State["job"] }) {
  const [top, setTop] = useState("");
  const [bottom, setBottom] = useState("");
  const [result, setResult] = useState<TriedRule | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (!job) return <p>Pin a class first. Then you can test your own idea of its mistake here.</p>;
  const { classNumber, op } = job;
  const test = async (event: FormEvent) => {
    event.preventDefault();
    const reply = await send<TriedRule>("/api/rule", {
      classNumber,
      rule: { top: plain(top), bottom: plain(bottom) },
    });
    setResult(reply.data);
    setProblem(reply.problem);
  };
  const field = "mt-1 min-h-11 w-full rounded border border-[#7C8AA5] bg-white px-3 text-section";
  const verdict = result && VERDICT[result.verdict];
  return (
    <>
      <p>
        What do you think the students in class {classNumber} do? Write it for{" "}
        <Sum a={"a" as never} b={"b" as never} op={op} c={"c" as never} d={"d" as never} />
      </p>
      <form onSubmit={test} className="mt-4 grid gap-3">
        <label>
          Top of their answer
          <input
            className={field}
            value={top}
            onChange={(event) => setTop(event.target.value)}
            maxLength={60}
            required
            autoComplete="off"
            placeholder="a + c"
          />
        </label>
        <label>
          Bottom of their answer
          <input
            className={field}
            value={bottom}
            onChange={(event) => setBottom(event.target.value)}
            maxLength={60}
            required
            autoComplete="off"
            placeholder="max(b, d)"
          />
        </label>
        <button type="submit" className="button w-fit">
          Test it
        </button>
      </form>
      <div aria-live="polite">
        {problem && <p className="mt-4 text-fail">{problem}</p>}
        {result && verdict && !problem && (
          <div className={`mt-5 border-l-4 pl-4 ${verdict.edge}`}>
            <p className={`text-section font-bold ${verdict.colour}`}>{verdict.word}</p>
            <p className="my-2">
              <RuleFraction rule={result.rule} marked={false} />
            </p>
            <p>
              On questions 1 to 8 it explains{" "}
              <strong>
                {result.seen.matched} of {result.seen.wrong}
              </strong>{" "}
              wrong answers.
            </p>
            <p className="mt-2">
              On the 4 kept from the agents it explains{" "}
              <strong>
                {result.kept.matched} of {result.kept.wrong}
              </strong>
              . It needs 70% of these to pass.
            </p>
          </div>
        )}
      </div>
      <p className="mt-5 text-note text-quiet">
        This is the same test the agents face. They are not told what you try. You can also use lcm(b, d),
        gcd, max, min and abs.
      </p>
    </>
  );
}
