"use client";

import { type FormEvent, type MouseEvent, useState } from "react";
import type { NetworkAgent } from "@/hub/view-network";
import { act, useAgents } from "./network";
import { JOB_TITLE } from "./words";

const CAN: Record<NetworkAgent["permissions"][number], string> = {
  submit_work: "hand in work",
  read_answers: "see student answers",
  hire: "hire agents",
};
/** No permission can give this. The hub hides names from every agent. */
const NEVER = "see student names";
const STATUS = { active: "Active", paused: "Paused", quarantined: "In quarantine" };
const SEES = { rows: "Student rows, names hidden", totals: "Class totals only", none: "Nothing" };
const SHOWN = 4;
const points = (n: number) => (n > 0 ? `+${n}` : String(n).replace("-", "\u2212"));

const permissions = (agent: NetworkAgent, allowed: boolean) =>
  (Object.keys(CAN) as (keyof typeof CAN)[])
    .filter((name) => agent.permissions.includes(name) === allowed)
    .map((name) => CAN[name]);

function Change({ change }: { change: NetworkAgent["history"][number] }) {
  const { points: n, reason, job, trust } = change;
  return (
    <li className="grid grid-cols-[2.5rem_1fr_auto] gap-x-2 border-t border-line py-1.5">
      <strong className={n > 0 ? "text-pass" : n < 0 ? "text-fail" : ""}>{points(n)}</strong>
      <span>
        {reason}. {job && `For ${job.about}: ${JOB_TITLE[job.skill].toLowerCase()}.`}
      </span>
      <strong>
        <span className="sr-only">Trust </span>
        {trust}
      </strong>
    </li>
  );
}

function TrustHistory({ agent: { name, history, startTrust } }: { agent: NetworkAgent }) {
  const older = history.slice(0, -SHOWN);
  return (
    <div data-tour="history">
      <h3 className="font-bold">Trust history</h3>
      <ol className="mt-1 text-note">
        <li className="flex justify-between py-1.5">
          Joined the network <strong>{startTrust}</strong>
        </li>
        {older.length > 0 && (
          <li className="border-t border-line py-1.5">
            <details>
              <summary className="link w-fit cursor-pointer">
                {older.length} earlier {older.length === 1 ? "change" : "changes"}
                <span className="sr-only"> for {name}</span>
              </summary>
              <ol className="mt-1.5">
                {older.map((change) => (
                  <Change key={change.id} change={change} />
                ))}
              </ol>
            </details>
          </li>
        )}
        {history.slice(-SHOWN).map((change) => (
          <Change key={change.id} change={change} />
        ))}
      </ol>
      {history.length === 0 && <p className="text-note text-quiet">No changes yet.</p>}
    </div>
  );
}

function Controls({ agent }: { agent: NetworkAgent }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const send = async (body: object) => setProblem(await act("/api/control", { agentId: agent.id, ...body }));
  const paused = agent.status === "paused";
  const toggle = (event: MouseEvent) => {
    // Resume takes the place of Pause, so the second half of a double click must not undo it.
    if (event.detail < 2) send({ action: paused ? "resume" : "pause" });
  };
  const reset = async (event: FormEvent) => {
    event.preventDefault();
    await send({ action: "resetTrust", reason });
    setReason("");
  };
  return (
    <div className="mt-4">
      {agent.status !== "quarantined" && (
        <button type="button" className={`button ${paused ? "" : "button-plain"}`} onClick={toggle}>
          {paused ? "Resume" : "Pause"} {agent.name}
        </button>
      )}
      {agent.canBeReset && !paused && (
        <form onSubmit={reset} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="grow">
            <span className="block text-note">Why should {agent.name} get another chance?</span>
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={300}
              required
              className="mt-1 min-h-11 w-full rounded border border-[#7C8AA5] bg-white px-3"
            />
          </label>
          <button type="submit" className="button">
            Reset {agent.name}
          </button>
        </form>
      )}
      {problem && (
        <p role="alert" className="mt-2 text-note text-fail">
          {problem}
        </p>
      )}
    </div>
  );
}

function AgentRow({ agent }: { agent: NetworkAgent }) {
  const { name, owner, status, skills, trust, workingOn, data, canBeHired } = agent;
  const doing = workingOn
    ? `${workingOn.handedIn ? "Waiting for a check on" : "Working on"} ${workingOn.about}`
    : "Not working";
  return (
    <li className="grid gap-x-10 gap-y-5 border-t border-ink py-6 md:grid-cols-3">
      <div data-tour="agent">
        <h2 className="font-hand text-[25px] leading-8">{name}</h2>
        <p>{owner}</p>
        <p>{skills.map((skill) => JOB_TITLE[skill]).join(", ")}</p>
        <p className="mt-2">
          <span className="text-heading font-bold">{trust}</span> trust
        </p>
        <p aria-live="polite">
          <strong className={status === "quarantined" ? "text-fail" : ""}>{STATUS[status]}</strong>. {doing}.
        </p>
        {status === "active" && !canBeHired && <p>Cannot be hired, because its trust is below 40.</p>}
        <Controls agent={agent} />
      </div>
      <dl data-tour="allowed" className="space-y-3">
        <div>
          <dt className="font-bold">Allowed to</dt>
          <dd>{permissions(agent, true).join(", ") || "nothing"}</dd>
        </div>
        <div>
          <dt className="font-bold">Not allowed to</dt>
          <dd>{[...permissions(agent, false), NEVER].join(", ")}</dd>
        </div>
        <div>
          <dt className="font-bold">Student data it can see now</dt>
          <dd>
            {SEES[data.sees]}. {data.why}
          </dd>
        </div>
      </dl>
      <TrustHistory agent={agent} />
    </li>
  );
}

/** One row for each agent, including the reserves. */
export function AgentList() {
  const { data, error } = useAgents();
  return (
    <>
      {error && (
        <p role="alert" className="mt-4 text-fail">
          {error.message}
        </p>
      )}
      {!data && !error && <p className="mt-6">Loading</p>}
      <ul className="mt-6">
        {data?.map((agent) => (
          <AgentRow key={agent.id} agent={agent} />
        ))}
      </ul>
    </>
  );
}
