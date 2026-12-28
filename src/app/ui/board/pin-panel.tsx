"use client";

import { useState } from "react";
import { act, type State } from "../network";
import { CLASS_TOPIC } from "../words";

/** Only classes whose answers code can check. There is nowhere to type a task or to choose an agent. */
export function PinPanel({ state }: { state: State }) {
  const [problem, setProblem] = useState<string | null>(null);
  const pin = async (classNumbers: number[]) => setProblem(await act("/api/jobs", { classNumbers }));
  const inARow = ["+", "-", "*"].flatMap((op) => state.classes.find((c) => c.op === op)?.number ?? []);
  const off = state.stopped !== null;
  return (
    <>
      <p>
        Pin a class quiz. The network chooses the agents, finds the mistake the class shares and writes
        practice for it.
      </p>
      <ul className="mt-4">
        {state.classes.map(({ number, op }) => (
          <li key={number} className="flex min-h-12 items-center justify-between gap-3 border-t border-line">
            <span>
              <strong>Class {number}</strong>, {CLASS_TOPIC[op]}
            </span>
            <button type="button" className="link min-h-11 px-1" disabled={off} onClick={() => pin([number])}>
              Pin<span className="sr-only"> class {number}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="border-t border-line pt-4">
        <button type="button" className="button" disabled={off} onClick={() => pin(inARow)}>
          Pin three in a row
        </button>
        <p className="mt-2 text-note">
          Adding, then subtracting, then multiplying. Watch trust change between them.
        </p>
      </div>
      {off && <p className="mt-3 text-note">Resume the network to pin a task.</p>}
      {problem && (
        <p role="alert" className="mt-3 text-fail">
          {problem}
        </p>
      )}
    </>
  );
}
