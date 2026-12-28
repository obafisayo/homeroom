"use client";

import { type FormEvent, useState } from "react";
import type { TriedLesson } from "@/hub/try-rule";
import { send, type Task } from "../network";

export const FIELD = "mt-1 min-h-11 w-full rounded border border-[#7C8AA5] bg-white px-3";
/** People type the signs they know. The rule language has only * and -. */
const plain = (text: string) => text.replaceAll("\u00d7", "*").replaceAll("\u2212", "-").trim().toLowerCase();
const VERDICT = {
  PASSED: { word: "Passed.", colour: "text-pass" },
  FAILED: { word: "Not passed.", colour: "text-fail" },
  NOT_ENOUGH_EVIDENCE: { word: "Not enough wrong answers to tell.", colour: "" },
};

/** The person's own idea of the mistake, tested exactly as an agent's is. */
export function TestRule({ task }: { task: Task }) {
  const [parts, setParts] = useState({ top: "", bottom: "1", ending: "", first: "", drop: "0", add: "" });
  const [result, setResult] = useState<TriedLesson | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const english = task.result.kind === "english";
  const letters = "letters" in task.result ? task.result.letters : null;
  const test = async (event: FormEvent) => {
    event.preventDefault();
    const { top, bottom, ending, first, drop, add } = parts;
    const every = { ending: "", drop: Number(drop), add: plain(add) };
    const cases = ending ? [{ ending: plain(ending), drop: 0, add: plain(first) }, every] : [every];
    const rule = english ? cases : { top: plain(top), bottom: plain(bottom) };
    const reply = await send<TriedLesson>("/api/rule", { jobId: task.id, rule });
    setResult(reply.data);
    setProblem(reply.problem);
  };
  const field = (key: keyof typeof parts, label: string, required = true) => (
    <label className="block">
      {label}
      <input
        className={FIELD}
        value={parts[key]}
        onChange={(event) => setParts({ ...parts, [key]: event.target.value })}
        maxLength={60}
        required={required}
        autoComplete="off"
      />
    </label>
  );
  return (
    <>
      <p>
        {english
          ? "What do these students do to a word?"
          : `What do these students work out? Use ${letters}.`}
      </p>
      <form onSubmit={test} className="mt-3 grid gap-3">
        {english ? (
          <>
            {field("ending", "If the word ends in (you can leave this empty)", false)}
            {parts.ending && field("first", "then add")}
            {field("drop", parts.ending ? "Otherwise, drop this many letters" : "Drop this many letters")}
            {field("add", "and add", false)}
          </>
        ) : (
          <>
            {field("top", "Their formula, such as a + b")}
            {field("bottom", "Divided by (1 if they do not divide)")}
          </>
        )}
        <button type="submit" className="button w-fit">
          Test it
        </button>
      </form>
      <div aria-live="polite" className="mt-3">
        {problem && <p className="text-fail">{problem}</p>}
        {result && (
          <p>
            <strong className={VERDICT[result.verdict].colour}>{VERDICT[result.verdict].word}</strong> It
            explains {result.seen.matched} of {result.seen.wrong} wrong answers the agent saw, and{" "}
            {result.kept.matched} of {result.kept.wrong} it never saw. It needs 70% of those to pass.
          </p>
        )}
      </div>
    </>
  );
}
