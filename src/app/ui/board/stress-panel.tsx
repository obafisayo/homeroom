"use client";

import { useState } from "react";
import type { StressName } from "@/server/stress";
import { act, type State } from "../network";

const TESTS: { name: StressName; label: string; about: string }[] = [
  { name: "lookalike", label: "Pr00f asks to join", about: "A stranger with a name that looks like Proof." },
  {
    name: "forged",
    label: "Slide in a forged card",
    about: "It says it is from Proof, but another key signed it.",
  },
  { name: "peek", label: "Quill peeks at student answers", about: "A Writer has no right to see them." },
  { name: "guesser", label: "Let in Hunch, who guesses", about: "A scripted bad agent. Then pin a class." },
  { name: "pause", label: "Pause whoever is working", about: "Try it while a task is running." },
];

export function StressPanel({ state }: { state: State }) {
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <>
      <p>
        Try to break your own network. Each test sends a real message through the same door as every agent,
        and the stamp is the network's real answer.
      </p>
      <ul className="mt-4">
        {TESTS.map(({ name, label, about }) => (
          <li key={name} className="border-t border-line py-3">
            <button
              type="button"
              className="link text-left disabled:text-quiet disabled:no-underline"
              disabled={state.stopped !== null}
              onClick={async () => setProblem(await act("/api/stress", { name }))}
            >
              {label}
            </button>
            <p className="text-note">{about}</p>
          </li>
        ))}
      </ul>
      {problem && (
        <p role="alert" className="border-t border-line pt-3 text-fail">
          {problem}
        </p>
      )}
    </>
  );
}
