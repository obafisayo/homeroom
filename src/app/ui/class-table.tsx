"use client";

import { useState } from "react";
import type { ClassTable as Table } from "@/hub/view";
import { Fraction, Sum } from "./fraction";

const FIRST_ROWS = 8;
const SPOKEN = { right: "right", mistake: "the class's mistake", other: "a different wrong answer" };

/** Every answer. Yellow marks the answers that the passed rule predicts, and nothing before that. */
export function ClassTable({ table, found }: { table: Table; found: boolean }) {
  const [all, setAll] = useState(false);
  const { questions, rows } = table;
  const seen = questions.filter((q) => !q.hidden).length;
  const edge = (index: number) => (index === seen ? "border-l-2 border-l-ink" : "");
  const label = "sticky left-0 z-10 bg-paper px-3 text-left font-normal whitespace-nowrap";
  return (
    <section aria-labelledby="class-title" className="mt-10">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="class-title" className="text-section font-bold">
          Class answers
        </h2>
        <p className="text-note">
          {found ? (
            <>
              <mark className="px-1">Yellow</mark> is the class's mistake. Grey is right. Black is another
              wrong answer.
            </>
          ) : (
            "Grey is right. Black is wrong."
          )}
        </p>
      </div>
      <section
        className="squared relative overflow-x-auto border-y border-ink"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling area must be reachable by keyboard
        tabIndex={0}
        aria-label="Class answers table"
      >
        <table className="w-full min-w-[980px] border-collapse text-center text-note">
          <thead>
            <tr className="border-b border-line">
              <td className={label} />
              <th colSpan={seen} className="py-2 font-normal">
                Questions the agents can see
              </th>
              <th colSpan={questions.length - seen} className={`font-normal ${edge(seen)}`}>
                Kept from the agents, to test them
              </th>
            </tr>
            <tr className="border-b border-ink">
              <th scope="col" className={label}>
                Student
              </th>
              {questions.map((q, index) => (
                <th key={q.id} scope="col" className={`px-2 py-2 font-normal ${edge(index)}`}>
                  <span className="block font-bold">Q{index + 1}</span>
                  <Sum {...q} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(all ? rows : rows.slice(0, FIRST_ROWS)).map((row) => (
              <tr key={row.label} className="border-b border-line">
                <th scope="row" className={label}>
                  {row.label}
                </th>
                {row.answers.map(({ n, d, kind }, index) => (
                  <td
                    key={questions[index].id}
                    className={`px-2 py-1 ${edge(index)} ${kind === "right" ? "text-quiet" : ""}`}
                  >
                    <Fraction n={n} d={d} marked={kind === "mistake"} />
                    <span className="sr-only">, {SPOKEN[kind]}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <button type="button" className="link mt-3 min-h-11" onClick={() => setAll(!all)}>
        {all ? `Show the first ${FIRST_ROWS} students` : `Show all ${rows.length} students`}
      </button>
    </section>
  );
}
