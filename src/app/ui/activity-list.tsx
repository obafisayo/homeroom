"use client";

import Link from "next/link";
import { useState } from "react";
import type { ActivityEntry } from "@/hub/view-activity";
import { useActivity } from "./network";

const FILTERS = [
  { name: "All", keep: () => true },
  { name: "Refused", keep: (entry: ActivityEntry) => entry.refused },
  { name: "By a person", keep: (entry: ActivityEntry) => entry.byPerson },
];
const time = (at: number) =>
  new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

function Entry({ entry }: { entry: ActivityEntry }) {
  const bad = entry.refused || entry.failed;
  return (
    <li data-tour="log" className="grid gap-x-6 border-t border-line py-3 md:grid-cols-[5rem_8rem_1fr_17rem]">
      <time dateTime={new Date(entry.at).toISOString()} className="text-note text-quiet md:leading-[26px]">
        {time(entry.at)}
      </time>
      <strong>{entry.who}</strong>
      <div>
        <p>{entry.did}</p>
        <p className="text-note text-quiet">Why: {entry.why}</p>
      </div>
      <p>
        <span className="sr-only">Result: </span>
        <span className={bad ? "font-bold text-fail" : ""}>{entry.result}</span>
        {entry.code && <span className="block text-note text-quiet">(Reason code: {entry.code})</span>}
      </p>
    </li>
  );
}

/** Everything that happened, newest first, with the reason for it. */
export function ActivityList() {
  const { data, error } = useActivity();
  const [filter, setFilter] = useState(FILTERS[0]);
  const [agent, setAgent] = useState("");
  const shown = data?.entries.filter((e) => filter.keep(e) && (!agent || e.involves.includes(agent))) ?? [];
  return (
    <>
      {data && !data.hasJob && (
        <p className="mt-6 border-l-4 border-action pl-4">
          No job has run yet.{" "}
          <Link href="/" className="link">
            Start one on the Job page
          </Link>
          , then come back to see what each agent did.
        </p>
      )}
      <div data-tour="filters" className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-4">
        <fieldset>
          <legend className="text-note">Show</legend>
          <div className="mt-1 flex">
            {FILTERS.map((choice) => (
              <button
                key={choice.name}
                type="button"
                aria-pressed={choice === filter}
                onClick={() => setFilter(choice)}
                className={`-ml-px min-h-11 border border-[#7C8AA5] px-4 first:ml-0 first:rounded-l last:rounded-r focus-visible:z-10 ${choice === filter ? "bg-ink font-bold text-white" : "bg-white"}`}
              >
                {choice.name}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          <span className="block text-note">Agent</span>
          <select
            name="agent"
            value={agent}
            onChange={(event) => setAgent(event.target.value)}
            className="mt-1 min-h-11 rounded border border-[#7C8AA5] bg-white px-3"
          >
            <option value="">Every agent</option>
            {data?.agents.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p role="alert" className="mt-4 text-fail">
          {error.message}
        </p>
      )}
      {!data && !error && <p className="mt-6">Loading</p>}
      {data?.limit && <p className="mt-4 text-note">Showing the latest {data.limit} actions.</p>}
      {data && shown.length === 0 && <p className="mt-6">Nothing to show for this choice.</p>}
      {data?.fingerprint && (
        <details data-tour="proof" className="mt-6 border-y border-line py-3">
          <summary className="link min-h-11 py-2">Check that this record was not changed</summary>
          <p className="mt-2 max-w-[46em]">
            Each entry includes a fingerprint of the one before it, so changing an old entry changes every
            fingerprint after it. Save the file now. If the record is ever rewritten, your copy will show it.
          </p>
          <p className="mt-3">
            Latest fingerprint: <span className="break-all">{data.fingerprint}</span>
          </p>
          <p className="mt-3">
            <a className="link" href="/api/proof" download="homeroom-proof.json">
              Download the signed record
            </a>
            , then check it on your own computer with <strong>npm run verify -- homeroom-proof.json</strong>
          </p>
        </details>
      )}
      <ol className="mt-6">
        {shown.map((entry) => (
          <Entry key={entry.seq} entry={entry} />
        ))}
      </ol>
    </>
  );
}
