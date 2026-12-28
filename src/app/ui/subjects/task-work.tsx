import type { Subject } from "@/core/subjects/boards";
import type { Task } from "../network";
import { DOING } from "../words";
import { Demo } from "./demo";
import { LessonResult } from "./lesson";
import { PhotoResult } from "./photo";
import { PosterResult } from "./poster";
import { titleOf } from "./task-paper";

/** Who tried, what the network decided, and why. */
function Tries({ tries }: Pick<Task, "tries">) {
  const verdict = (status: string) => {
    if (status === "PASSED") return <strong className="text-pass">Passed</strong>;
    if (status === "FAILED" || status === "EXPIRED") return <strong className="text-fail">Failed</strong>;
    return <strong>{status === "CANCELLED" ? "Did not finish" : "Working"}</strong>;
  };
  return (
    <ol>
      {tries.map(({ id, name, status, why, points, trust }) => (
        <li key={id} className="border-t border-line py-3">
          {name}: {verdict(status)}
          {why && `. ${why}`}
          {points !== null &&
            (points === 0
              ? ". No change in trust"
              : `. Trust ${points > 0 ? "up" : "down"} ${Math.abs(points)}, now ${trust}`)}
          .
        </li>
      ))}
    </ol>
  );
}

/** What the board shows for one piece of work: who did it, the worked example, then the detail. */
export function TaskWork({ subject, task }: { subject: Subject; task: Task }) {
  const { result, tries, status, problem, id } = task;
  const working = status === "open" ? tries.at(-1) : undefined;
  const shown = "practice" in result ? result.practice.find(({ faulty }) => faulty) : undefined;
  return (
    <div className="mt-6">
      <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <h1 className="font-hand text-[34px] leading-10">{titleOf(task)}</h1>
          <div aria-live="polite">
            {working && !problem && (
              <p className="mt-1">
                {working.name} {DOING[result.kind]}. This takes up to two minutes.
              </p>
            )}
            {problem && <p className="mt-1 text-fail">{problem}</p>}
            {!problem && (status === "failed" || status === "cancelled") && (
              <p className="mt-1">No specialist finished this one. Pin a new one.</p>
            )}
          </div>
          {shown && "topic" in result && (
            <div className="mt-4">
              <Demo subject={subject} example={{ ...shown, topic: result.topic }} />
            </div>
          )}
        </div>
        <section aria-labelledby="tries-title">
          <h2 id="tries-title" className="pb-2 font-hand text-[25px] leading-8">
            Who worked on it
          </h2>
          <Tries tries={tries} />
        </section>
      </div>
      {result.kind === "design" ? (
        <PosterResult jobId={id} result={result} />
      ) : result.kind === "edit_image" ? (
        <PhotoResult jobId={id} result={result} />
      ) : (
        <LessonResult result={result} />
      )}
    </div>
  );
}
