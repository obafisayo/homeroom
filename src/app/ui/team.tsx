import type { JobView } from "@/hub/view";
import { workingNow } from "./header";
import type { State } from "./network";
import { useJustChanged } from "./use-just-changed";
import { JOB_TITLE, LEFT_OUT, statusOf } from "./words";

type Member = JobView["team"][number];
const TONE = { pass: "text-pass", fail: "text-fail", plain: "text-ink" };
const ORDER = ["diagnose", "write_practice", "check_practice"] as const;

function WhyThisAgent({ name, ranked, excluded }: Member) {
  return (
    <details className="mt-1">
      <summary className="link w-fit cursor-pointer text-note">
        Why this agent?<span className="sr-only"> The ranking for {name}</span>
      </summary>
      <table className="mt-2 w-full text-left text-note">
        <caption className="sr-only">Agents who could take this work, best first</caption>
        <thead>
          <tr className="border-b border-line">
            <th className="py-1 font-bold">Rank</th>
            <th className="font-bold">Agent</th>
            <th className="font-bold">Trust</th>
            <th className="font-bold">Jobs passed</th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((agent) => (
            <tr key={agent.displayName} className="border-b border-line">
              <td className="py-1">{agent.rank}</td>
              <td>{agent.displayName}</td>
              <td>{agent.trust}</td>
              <td>{agent.completedJobs}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {excluded.length > 0 && (
        <>
          <p className="mt-2 text-note font-bold">Left out</p>
          <ul className="text-note">
            {excluded.map(({ displayName, reasonCode }) => (
              <li key={displayName}>
                {displayName}: {LEFT_OUT[reasonCode] ?? reasonCode}
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}

function trustLine({ trust, trustNow }: Member): string {
  if (!trust) return `Trust ${trustNow}, unchanged`;
  if (trust.capped) return `Trust ${trust.after}, +0: ${trust.capped}`;
  return trust.before === trust.after
    ? `Trust ${trust.after}, unchanged`
    : `Trust ${trust.before} to ${trust.after}`;
}

function AgentRow({ member, recorded }: { member: Member; recorded: boolean }) {
  const { text, tone } = statusOf(member);
  const open = member.status === "OFFERED" || member.status === "ACCEPTED";
  const justChanged = useJustChanged(member.contractId, member.status);
  // A step that a person stopped never got its answer.
  const usedAi = !open && member.reasonCode !== "STOPPED_BY_HUMAN";
  return (
    <li className={`border-t border-line py-3 ${justChanged ? "settled" : ""}`}>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span>
          <strong>{member.name}</strong>, {member.owner}
        </span>
        <strong className={TONE[tone]}>{text}</strong>
      </p>
      <p className="text-note">
        {member.hiredBy ? `Hired by ${member.hiredBy}` : "Chosen by the network"}: {member.why}.
      </p>
      <p className="text-note">{open ? `Trust ${member.trustNow}` : trustLine(member)}</p>
      {usedAi && (
        <p className="text-note text-quiet">{recorded ? "Recorded AI response" : "Live AI response"}</p>
      )}
      <WhyThisAgent {...member} />
    </li>
  );
}

/** The network at work: who is on the job, who hired them, why, and what it did to their trust. */
export function Team({ state, job }: { state: State; job: JobView | null }) {
  const team = job?.team ?? [];
  const missing = ORDER.filter((skill) => !team.some((member) => member.skill === skill));
  const ended = job !== null && job.status !== "open";
  const busy = state.running && !state.stopped;
  return (
    <section id="status" tabIndex={-1} aria-labelledby="team-title" className="outline-none">
      <h2 id="team-title" className="text-note text-quiet">
        {busy ? "Working now" : "Status"}
      </h2>
      <p aria-live="polite" className="mb-4 text-section font-bold">
        {workingNow(state)}
      </p>
      {job?.status === "ready" && !busy && (
        <a href="#practice" className="button mb-4">
          Review {job.practice.length} questions
        </a>
      )}
      <ul>
        {team.map((member) => (
          <AgentRow key={member.contractId} member={member} recorded={state.recorded} />
        ))}
        {missing.map((skill) => (
          <li key={skill} className="flex justify-between gap-3 border-t border-line py-3 text-quiet">
            <span>{JOB_TITLE[skill]}</span>
            <span>{ended ? "Not hired" : "Not hired yet"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
