"use client";

import { type FormEvent, useState } from "react";
import { moveFocus } from "./move-focus";
import { act, type State, useNetwork } from "./network";

const time = (at: number) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** On every page, above everything else, while the network is stopped. */
export function StoppedBanner() {
  const { data } = useNetwork();
  return data?.stopped ? <StoppedNotice stopped={data.stopped} /> : null;
}

function StoppedNotice({ stopped }: { stopped: NonNullable<State["stopped"]> }) {
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    const failed = await act("/api/control", { action: "note", reason: note });
    setProblem(failed);
    if (!failed) setNote("");
  };
  const resume = async () => {
    setProblem(await act("/api/control", { action: "resumeAll" }));
    moveFocus("page");
  };
  return (
    <section
      id="stopped"
      tabIndex={-1}
      aria-labelledby="stopped-title"
      className="mb-8 border-2 border-ink bg-white p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="stopped-title" className="font-hand text-[25px] leading-8">
            Everything is stopped
          </h2>
          <p>
            {stopped.reason} at {time(stopped.at)}. No agent can do anything until you resume. Stopping costs
            no agent any trust.
          </p>
        </div>
        <button type="button" className="button" onClick={resume}>
          Resume
        </button>
      </div>
      {stopped.note ? (
        <p className="mt-3 border-t border-line pt-3">Your note: {stopped.note}</p>
      ) : (
        <form onSubmit={save} className="mt-3 flex flex-wrap items-end gap-3 border-t border-line pt-3">
          <label className="grow">
            <span className="block text-note">Add a note about why (optional)</span>
            <input
              name="note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={300}
              required
              className="mt-1 min-h-11 w-full rounded border border-[#7C8AA5] bg-white px-3"
            />
          </label>
          <button type="submit" className="link min-h-11">
            Save note
          </button>
        </form>
      )}
      {problem && (
        <p role="alert" className="mt-2 text-fail">
          {problem}
        </p>
      )}
    </section>
  );
}
