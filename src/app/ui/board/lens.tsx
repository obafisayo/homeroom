"use client";

import type { ReactNode } from "react";
import type { Lens } from "@/hub/lens";
import type { BoardView } from "@/hub/view-board";
import { Rows, Totals } from "../data-shrinks";
import { RuleFraction, Sum, WithFractions } from "../fraction";
import { useLens } from "../network";

type PickerProps = {
  agents: BoardView["agents"];
  viewer: string | null;
  choose: (agentId: string | null) => void;
};

export function LensPicker({ agents, viewer, choose }: PickerProps) {
  return (
    <label data-tour="lens" className="mb-6 flex w-fit flex-wrap items-center gap-x-3 gap-y-1">
      <span className="font-hand text-[23px]">View board as</span>
      <select
        value={viewer ?? ""}
        onChange={(event) => choose(event.target.value || null)}
        className="min-h-11 rounded border border-[#7C8AA5] bg-white px-3"
      >
        <option value="">You, the teacher</option>
        {agents.map(({ id, name, trust }) => (
          <option key={id} value={id}>
            {name}, trust {trust}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Tape over something this agent is never sent. */
const Covered = ({ children }: { children: ReactNode }) => (
  <p className="taped my-4 flex min-h-16 items-center justify-center px-6 py-3 text-center font-bold">
    {children}
  </p>
);

function Diagnoser({ lens }: { lens: Extract<Lens, { kind: "diagnoser" }> }) {
  const { data, name, covered } = lens;
  return (
    <>
      <h3 className="mt-6 font-bold">
        {!data
          ? "Student answers"
          : "rows" in data
            ? `${data.rows?.length} students, names hidden${(data.rows?.length ?? 0) < 30 ? ". A newcomer on trial sees only some of the class" : ""}`
            : "Class totals only"}
      </h3>
      {!data ? (
        <Covered>{name} cannot see any student data now</Covered>
      ) : data.rows ? (
        <div className="slip mt-2 px-4 pb-1">
          <Rows questions={data.questions} rows={data.rows} />
        </div>
      ) : (
        <>
          <p>Its trust is below 40, so the student rows are gone.</p>
          <div className="slip mt-2 max-w-[440px] px-4 pb-1">
            <Totals questions={data.questions} totals={data.totals} />
          </div>
        </>
      )}
      <Covered>Questions 9 to 12: {covered} questions kept from every agent</Covered>
      <Covered>Real names of the students</Covered>
    </>
  );
}

function Writer({ lens }: { lens: Extract<Lens, { kind: "writer" }> }) {
  return (
    <>
      <h3 className="mt-6 font-bold">The mistake to write for</h3>
      <p className="mt-2">
        <RuleFraction rule={lens.rule} /> <WithFractions text={lens.explanation} />
      </p>
      <h3 className="mt-6 font-bold">Questions 1 to 8, so it does not repeat them</h3>
      <ul className="mt-2 flex flex-wrap gap-x-8 gap-y-3">
        {lens.quiz.map((question) => (
          <li key={question.id}>
            <Sum {...question} />
          </li>
        ))}
      </ul>
      <Covered>Every student's answers</Covered>
      <Covered>Questions 9 to 12</Covered>
    </>
  );
}

function Checker({ lens }: { lens: Extract<Lens, { kind: "checker" }> }) {
  return (
    <>
      <h3 className="mt-6 font-bold">{lens.stories.length} stories, one of them a test from the network</h3>
      <p>
        It can read the numbers, because it has to say which sum each story asks for. It is not told which is
        the test.
      </p>
      <ol className="mt-3 max-w-[60em] list-decimal pl-6">
        {lens.stories.map(({ storyId, story }) => (
          <li key={storyId} className="border-t border-line py-2">
            <WithFractions text={story} />
          </li>
        ))}
      </ol>
      <Covered>The sum each story was written for, the options and the right answers</Covered>
      <Covered>The class's mistake and every student's answers</Covered>
    </>
  );
}

/** What one agent was really sent for this task. Anything taped over never leaves the hub for that agent. */
export function LensView({ jobId, agentId }: { jobId: string; agentId: string }) {
  const { data: lens, error } = useLens(jobId, agentId);
  if (!lens) return <p className="mt-8">{error ? error.message : "Looking through its eyes."}</p>;
  const { name, trust, kind } = lens;
  return (
    <section aria-labelledby="lens-title">
      <h2 id="lens-title" className="font-hand text-[34px] leading-10">
        What {name} sees
      </h2>
      <p className="mt-1">
        Trust {trust}
        {lens.status !== "active" && `, ${lens.status}`}.{" "}
        {kind === "nothing"
          ? `${name} was not given any work on this task.`
          : lens.working
            ? "It is working on this now."
            : kind === "diagnoser"
              ? "Its work on this task is over, so it can no longer ask. This is what its trust would allow now."
              : "This is what it was sent."}
      </p>
      {kind === "nothing" && <Covered>Nothing on this task is shown to {name}</Covered>}
      {kind === "diagnoser" && <Diagnoser lens={lens} />}
      {kind === "writer" && <Writer lens={lens} />}
      {kind === "checker" && <Checker lens={lens} />}
    </section>
  );
}
