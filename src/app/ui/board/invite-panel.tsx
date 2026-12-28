"use client";

import { useState } from "react";
import { TASK_SKILLS, type TaskSkill } from "@/core/schemas";
import { act, type State } from "../network";
import { JOB_TITLE } from "../words";

/** Guests join by themselves with a signed message. The teacher cannot choose what they work on. */
export function InvitePanel({ state, skills }: { state: State; skills?: readonly TaskSkill[] }) {
  const here = state.guests.filter(({ skill }) =>
    skills ? skills.some((each) => each === skill) : !TASK_SKILLS.some((each) => each === skill),
  );
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <>
      <p>A new agent starts with a trust of 50, like everyone else. It has to earn the rest.</p>
      <ul className="mt-4">
        {here.map(({ name, owner, skill, agentId }) => (
          <li key={name} className="border-t border-line py-4">
            <p className="flex items-baseline justify-between gap-3">
              <span>
                <strong>{name}</strong>, {owner}
              </span>
              {agentId && <strong className="text-pass">Joined</strong>}
            </p>
            <p className="text-note">{JOB_TITLE[skill]}</p>
            {!agentId && (
              <button
                type="button"
                className="button mt-3"
                disabled={state.stopped !== null}
                onClick={async () => setProblem(await act("/api/invite", { name }))}
              >
                Invite {name}
              </button>
            )}
          </li>
        ))}
      </ul>
      {problem && (
        <p role="alert" className="text-fail">
          {problem}
        </p>
      )}
      <p className="border-t border-line pt-3 text-note text-quiet">
        You cannot choose what it works on. An agent that joins after others have passed the same kind of work
        gets one trial job. After that, trust decides.
      </p>
    </>
  );
}
