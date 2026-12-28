"use client";

import { useEffect, useState } from "react";
import type { Op } from "@/core/questions";
import type { ClassTable } from "@/hub/view";
import { act } from "../network";

const read = (text: string) => {
  const [, n, d] = text.trim().match(/^(\d{1,3})\s*\/\s*(\d{1,3})$/) ?? [];
  return d && Number(d) > 0 ? { n: Number(n), d: Number(d) } : null;
};

type Props = { number: number; op: Op; done: () => void };

/** Questions 9 to 12 only. Agents never see these, so a change here tests them without telling them. */
export function EditAnswers({ number, op, done }: Props) {
  const [table, setTable] = useState<ClassTable | null>(null);
  const [cells, setCells] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    fetch(`/api/state?class=${number}`)
      .then((reply) => reply.json())
      .then(setTable, () => setProblem("The class could not be loaded. Try again."));
  }, [number]);
  if (!table) return <p>{problem ?? "Loading the answers."}</p>;

  const open = table.questions.flatMap((question, index) => (question.hidden ? [{ question, index }] : []));
  const changed = Object.keys(cells).length;
  const change = (key: string, text: string, was: string) =>
    setCells(({ [key]: _, ...rest }) => (text === was ? rest : { ...rest, [key]: text }));
  /** Gives every wrong answer another mistake: the wrong operation on tops and bottoms. */
  const swap = () => {
    const next: Record<string, string> = {};
    for (const [student, row] of table.rows.entries())
      for (const { question: q, index } of open)
        if (row.answers[index].kind !== "right")
          next[`${student} ${q.id}`] = op === "*" ? `${q.a + q.c}/${q.b + q.d}` : `${q.a * q.c}/${q.b * q.d}`;
    setCells(next);
  };
  const pin = async () => {
    const edits = Object.entries(cells).map(([key, text]) => {
      const [student, question] = key.split(" ");
      return { student: Number(student), question, answer: read(text) };
    });
    if (edits.some((edit) => !edit.answer))
      return setProblem("Write each answer as a fraction, such as 5/20.");
    const failed = await act("/api/jobs", { classNumbers: [number], edits });
    if (failed) setProblem(failed);
    else done();
  };
  return (
    <>
      <p>
        <strong>Class {number}, questions 9 to 12.</strong> The agents never see these answers. Change them,
        and a rule that fits questions 1 to 8 can fail here.
      </p>
      <p className="mt-2 text-note">
        An edited class changes nobody's trust. You cannot use it to score an agent.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className="button" disabled={changed === 0} onClick={pin}>
          Pin with {changed} changed
        </button>
        <button type="button" className="link min-h-11" onClick={swap}>
          Swap in another mistake
        </button>
        <button type="button" className="link min-h-11" onClick={done}>
          Cancel
        </button>
      </div>
      {problem && (
        <p role="alert" className="mt-2 text-fail">
          {problem}
        </p>
      )}
      <table className="mt-3 w-full border-collapse text-note">
        <thead>
          <tr className="border-b border-ink">
            <th scope="col" className="text-left">
              Student
            </th>
            {open.map(({ question: q, index }) => (
              <th key={q.id} scope="col" className="py-1 font-normal">
                <strong className="block">Q{index + 1}</strong>
                {q.a}/{q.b} {op} {q.c}/{q.d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, student) => (
            <tr key={row.label} className="border-b border-line">
              <th scope="row" className="text-left font-normal">
                {row.label.replace("Student ", "")}
              </th>
              {open.map(({ question: q, index }) => {
                const key = `${student} ${q.id}`;
                const was = `${row.answers[index].n}/${row.answers[index].d}`;
                return (
                  <td key={q.id} className="p-0.5">
                    <input
                      aria-label={`${row.label}, question ${index + 1}`}
                      value={cells[key] ?? was}
                      onChange={(event) => change(key, event.target.value, was)}
                      className={`h-9 w-full rounded border text-center ${key in cells ? "border-2 border-ink font-bold" : "border-line"}`}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
