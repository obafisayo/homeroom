"use client";

import { useState } from "react";
import type { JobView } from "@/hub/view";
import { Fraction, WithFractions, WorkingOut } from "./fraction";
import { moveFocus } from "./move-focus";
import { act } from "./network";

type Question = JobView["practice"][number];

function PracticeQuestion({ question, number }: { question: Question; number: number }) {
  return (
    <li className="border-t border-line py-5">
      <p className="max-w-[38em]">
        <strong>{number}.</strong> <WithFractions text={question.story} />
      </p>
      <ul className="mt-3 grid gap-2">
        {question.options.map(({ n, d, right, working }, index) => (
          <li key={`${n}/${d}`} className="flex min-h-[46px] flex-wrap items-center gap-x-3">
            <span className="w-4 text-quiet">{"ABCD"[index]}</span>
            <Fraction n={n} d={d} marked={working !== null} />
            {right && <strong className="text-pass">Right answer</strong>}
            {working && (
              <span className="flex flex-wrap items-center gap-x-2 text-note">
                The class's mistake: <WorkingOut working={working} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </li>
  );
}

/** The finished questions, the teacher's decision, and then who should get them. */
export function Practice({ job, stopped, ask }: { job: JobView; stopped: boolean; ask: () => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const { practice, approval, practiceGroup } = job;
  const approve = async () => {
    setProblem(await act("/api/control", { action: "approve", jobId: job.id }));
    moveFocus("group");
  };
  return (
    <section
      id="practice"
      tabIndex={-1}
      aria-labelledby="practice-title"
      className="scroll-mt-6 outline-none"
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="practice-title" className="font-hand text-[25px] leading-8">
          Practice questions
        </h2>
        {practice.length > 0 && (
          <button type="button" className="link" onClick={ask}>
            Ask for a hint
          </button>
        )}
      </div>
      {practice.length === 0 ? (
        <p className="mt-1 text-quiet">
          {job.status === "open"
            ? "Six questions will appear here once they are written."
            : "No questions were finished."}
        </p>
      ) : (
        <ol className="mt-3 grid gap-x-12 lg:grid-cols-2">
          {practice.map((question, index) => (
            <PracticeQuestion key={question.id} question={question} number={index + 1} />
          ))}
        </ol>
      )}

      {practiceGroup ? (
        <div id="group" tabIndex={-1} className="mt-4 border-t border-ink pt-4 outline-none">
          <p className="font-bold">Approved. Give this practice to these {practiceGroup.length} students:</p>
          <ul className="mt-2 columns-2 gap-8 md:columns-4">
            {practiceGroup.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-ink pt-4">
          <button type="button" className="button" disabled={!approval.allowed || stopped} onClick={approve}>
            Approve practice
          </button>
          <p>
            {approval.allowed && stopped
              ? "Resume the network first."
              : approval.allowed
                ? "All 6 questions passed the maths checks and the story check. Approving shows which students need them."
                : `${approval.waitingFor}.`}
          </p>
        </div>
      )}
      {problem && (
        <p role="alert" className="mt-2 text-fail">
          {problem}
        </p>
      )}
    </section>
  );
}
