"use client";

import { type FormEvent, useState } from "react";
import { MAX_ASK, readyAsks } from "@/core/talk";
import { WithFractions } from "../fraction";
import { type State, send } from "../network";
import { JOB_TITLE } from "../words";

type Job = NonNullable<State["job"]>;
const DONE = ["SUBMITTED", "PASSED", "FAILED"];

/** Everyone on this job who has handed something in. */
export const canAnswer = (job: Job | null) =>
  job?.team.filter((member) => DONE.includes(member.status)) ?? [];

type Props = { state: State; job: Job | null; chosen: string | null; choose: (contractId: string) => void };

export function AskPanel({ state, job, chosen, choose }: Props) {
  const [waitingFor, setWaitingFor] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [own, setOwn] = useState("");
  const people = canAnswer(job);
  if (!job || people.length === 0)
    return <p>Agents can answer once they have handed in some work. Start a class first.</p>;

  const member = people.find((m) => m.contractId === chosen) ?? people[0];
  const { contractId, name, skill } = member;
  const ask = async (body: { ready: number } | { text: string }) => {
    setWaitingFor(name);
    setProblem(null);
    const reply = await send("/api/ask", { contractId, ...body });
    setProblem(reply.problem);
    setWaitingFor(null);
    if (!reply.problem) setOwn("");
  };
  const askOwn = (event: FormEvent) => {
    event.preventDefault();
    ask({ text: own });
  };
  const busy = waitingFor !== null || state.stopped !== null;
  const said = job.talk.filter((line) => line.contractId === contractId && !line.waiting);
  return (
    <>
      <fieldset>
        <legend className="sr-only">Who do you want to ask?</legend>
        <div className="flex flex-wrap gap-2">
          {people.map((person) => (
            <label
              key={person.contractId}
              className="cursor-pointer rounded-full border-2 border-line px-4 py-1 has-[:checked]:border-ink has-[:checked]:font-bold has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-action"
            >
              <input
                type="radio"
                name="agent"
                className="sr-only"
                checked={person.contractId === contractId}
                onChange={() => choose(person.contractId)}
              />
              {person.name}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="mt-2 border-l-4 border-ink pl-3 text-note">
        <strong>Questions only.</strong> The network does not check what an agent says here. It never changes
        trust, the mistake or the practice.
      </p>
      <p className="mt-2 text-note text-quiet">{JOB_TITLE[skill]}</p>

      <ul className="mt-3">
        {readyAsks(skill, job.practice.length).map(({ text }, ready) => (
          <li key={text} className="border-t border-line">
            <button
              type="button"
              disabled={busy}
              onClick={() => ask({ ready })}
              className="min-h-11 w-full py-2 text-left text-action underline-offset-4 hover:underline disabled:text-quiet disabled:no-underline"
            >
              {text}
            </button>
          </li>
        ))}
      </ul>
      {!state.live && state.recorded ? (
        <p className="border-t border-line pt-3 text-note text-quiet">
          This copy uses recorded answers. With live AI you can also type your own question.
        </p>
      ) : (
        <form onSubmit={askOwn} className="border-t border-line pt-3">
          <label>
            Your own question
            <textarea
              value={own}
              onChange={(event) => setOwn(event.target.value)}
              maxLength={MAX_ASK}
              rows={3}
              required
              className="mt-1 w-full rounded border border-[#7C8AA5] bg-white px-3 py-2"
            />
          </label>
          <p className="text-note text-quiet">Leave out student names. Agents never see them.</p>
          <button type="submit" className="button mt-2" disabled={busy}>
            Ask {name}
          </button>
        </form>
      )}

      <div aria-live="polite" className="mt-5">
        {waitingFor && <p className="font-bold">{waitingFor} is answering.</p>}
        {problem && <p className="text-fail">{problem}</p>}
        {said.length > 0 && (
          <ul className="grid gap-5">
            {[...said].reverse().map((line) => (
              <li key={line.id}>
                <p className="font-hand text-[19px] leading-6">{line.question}</p>
                <p className="mt-1 border-l-4 border-ink pl-3">
                  {line.answer ? <WithFractions text={line.answer} /> : `${line.agent} did not answer.`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
