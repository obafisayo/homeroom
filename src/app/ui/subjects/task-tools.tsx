"use client";

import { useState } from "react";
import type { TaskSkill } from "@/core/schemas";
import { MAX_ASK, readyAsks } from "@/core/talk";
import type { StressName, StressResult } from "@/server/stress";
import { WithFractions } from "../fraction";
import { send, type Task } from "../network";
import { FIELD } from "./test-rule";

export function AskAbout({ task, contractId, name }: { task: Task; contractId: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [own, setOwn] = useState("");
  const ask = async (body: { ready: number } | { text: string }) => {
    setBusy(true);
    const reply = await send("/api/ask", { contractId, ...body });
    setProblem(reply.problem);
    setBusy(false);
    if (!reply.problem) setOwn("");
  };
  const said = task.talk.filter((line) => line.contractId === contractId && !line.waiting);
  return (
    <>
      <p>The network does not check what an agent says here, and it changes no trust.</p>
      <ul className="mt-2">
        {readyAsks(task.result.kind, 0).map(({ text }, ready) => (
          <li key={text}>
            <button
              type="button"
              className="link py-1 text-left"
              disabled={busy}
              onClick={() => ask({ ready })}
            >
              {text}
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3"
        onSubmit={(event) => {
          event.preventDefault();
          ask({ text: own });
        }}
      >
        <label>
          Your own question
          <input
            className={FIELD}
            value={own}
            onChange={(event) => setOwn(event.target.value)}
            maxLength={MAX_ASK}
            required
            autoComplete="off"
          />
        </label>
        <button type="submit" className="button mt-2" disabled={busy}>
          Ask {name}
        </button>
      </form>
      <div aria-live="polite" className="mt-3">
        {busy && <p className="font-bold">{name} is answering.</p>}
        {problem && <p className="text-fail">{problem}</p>}
        {[...said].reverse().map(({ id, question, answer }) => (
          <div key={id} className="mt-3">
            <p className="font-bold">{question}</p>
            <p>{answer ? <WithFractions text={answer} /> : `${name} did not answer.`}</p>
          </div>
        ))}
      </div>
    </>
  );
}

export function StressTest({ skill, name }: { skill: TaskSkill; name: string }) {
  const [results, setResults] = useState<StressResult[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const tests: { test: StressName; label: string }[] = [
    { test: "lookalike", label: "A stranger joins under a copied name" },
    { test: "forged", label: "Someone forges a message from an agent" },
    { test: "peek", label: `${name} asks to see student answers` },
    { test: "guesser", label: "Let in a bad agent that only guesses" },
    { test: "pause", label: "Pause whoever is working" },
  ];
  const run = async (test: StressName) => {
    const reply = await send<StressResult>("/api/stress", { name: test, skill });
    setProblem(reply.problem);
    if (reply.data) setResults([reply.data, ...results].slice(0, 5));
  };
  return (
    <>
      <p>Each one is scripted, and sends a real message through the same door as every agent.</p>
      <ul className="mt-2">
        {tests.map(({ test, label }) => (
          <li key={test}>
            <button type="button" className="link py-1 text-left" onClick={() => run(test)}>
              {label}
            </button>
          </li>
        ))}
      </ul>
      <div aria-live="polite">
        {problem && <p className="mt-2 text-fail">{problem}</p>}
        {results.map(({ id, title, stamp, reason }) => (
          <p key={id} className="mt-2">
            {title}: <strong>{stamp}</strong>. {reason}
          </p>
        ))}
      </div>
    </>
  );
}
