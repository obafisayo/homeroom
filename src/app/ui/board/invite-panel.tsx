"use client";

import { useState } from "react";
import { type State, send } from "../network";
import { JOB_TITLE } from "../words";

type Props = { state: State; requested: string[]; request: (agentIds: string[]) => void };

/** Guests join by themselves with a signed message. Asking for one still leaves every hiring rule in force. */
export function InvitePanel({ state, requested, request }: Props) {
  const [problem, setProblem] = useState<string | null>(null);
  const invite = async (name: string) => setProblem((await send("/api/invite", { name })).problem);
  const toggle = (id: string) =>
    request(requested.includes(id) ? requested.filter((known) => known !== id) : [...requested, id]);
  return (
    <>
      <p>A new agent starts with a trust of 50, like everyone else. It has to earn the rest.</p>
      <ul className="mt-4">
        {state.guests.map(({ name, owner, skill, agentId }) => (
          <li key={name} className="border-t border-line py-4">
            <p className="flex items-baseline justify-between gap-3">
              <span>
                <strong>{name}</strong>, {owner}
              </span>
              {agentId && <strong className="text-pass">Joined</strong>}
            </p>
            <p className="text-note">{JOB_TITLE[skill]}</p>
            {agentId ? (
              <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-action"
                  checked={requested.includes(agentId)}
                  onChange={() => toggle(agentId)}
                />
                Ask for {name} on the next class
              </label>
            ) : (
              <button
                type="button"
                className="button mt-3"
                disabled={state.stopped !== null}
                onClick={() => invite(name)}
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
        If you ask for an agent it is picked first, but only if its trust is 40 or more and it shares no owner
        with the others on the job.
      </p>
    </>
  );
}
