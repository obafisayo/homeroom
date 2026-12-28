"use client";

import Link from "next/link";
import { useState } from "react";
import { SUBJECTS } from "@/core/subjects/boards";
import { act, type State } from "../network";
import { SUBJECT } from "../subjects/words";
import { CLASS_TOPIC } from "../words";
import { EditAnswers } from "./edit-answers";
import { NewClassForm } from "./new-class";

/** Only classes whose answers code can check. A mistake can be typed, never a task, and nobody can choose an agent. */
export function PinPanel({ state }: { state: State }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [editing, setEditing] = useState<State["classes"][number] | null>(null);
  const pin = async (classNumbers: number[]) => setProblem(await act("/api/jobs", { classNumbers }));
  const inARow = ["+", "-", "*"].flatMap((op) => state.classes.find((c) => c.op === op)?.number ?? []);
  const off = state.stopped !== null;
  if (editing) return <EditAnswers {...editing} done={() => setEditing(null)} />;
  return (
    <>
      <p>
        Pin a class quiz. The network chooses the agents, finds the mistake the class shares and writes
        practice for it.
      </p>
      <NewClassForm live={state.live} off={off} />
      <section className="mt-4 border-2 border-ink p-4">
        <h3 className="font-hand text-[21px]">Other subjects</h3>
        <p className="mt-1">Each has a board and agents of its own.</p>
        <ul className="mt-2">
          {SUBJECTS.map((subject) => (
            <li key={subject}>
              <Link className="link inline-block py-1" href={`/subjects/${subject}`}>
                {SUBJECT[subject].name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <h3 className="mt-6 font-hand text-[21px]">Classes with saved answers</h3>
      <p className="text-note">The same class gives the same result every time, so anyone can check it.</p>
      <ul className="mt-2">
        {state.classes.map(({ number, op }) => (
          <li key={number} className="flex min-h-12 items-center justify-between gap-3 border-t border-line">
            <span>
              <strong>Class {number}</strong>, {CLASS_TOPIC[op]}
            </span>
            <span className="whitespace-nowrap">
              <button
                type="button"
                className="link min-h-11 px-2"
                disabled={off}
                onClick={() => setEditing({ number, op })}
              >
                Edit<span className="sr-only"> class {number} first</span>
              </button>
              <button
                type="button"
                className="link min-h-11 px-2"
                disabled={off}
                onClick={() => pin([number])}
              >
                Pin<span className="sr-only"> class {number}</span>
              </button>
            </span>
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
