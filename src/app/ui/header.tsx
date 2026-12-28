"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { PhoneNav, WideNav } from "./nav";
import { act, type State, useNetwork } from "./network";
import { DOING, TO_HIRE } from "./words";

/** One line on who is working at this moment. */
export function workingNow({ stopped, job, running, taskNow }: State): string {
  if (stopped) return "Everything is stopped";
  if (taskNow) return `${taskNow.name} ${DOING[taskNow.skill]}`;
  if (job?.workingNow) return `${job.workingNow.name} ${DOING[job.workingNow.skill]}`;
  if (running && job?.hiring) return `${job.hiring.name} is hiring ${TO_HIRE[job.hiring.skill]}`;
  if (job?.status === "ready") return "Finished, ready for you to approve";
  if (job?.status === "approved") return "Finished and approved";
  return "Nobody is working";
}

/** Always active. One press stops at once, with nothing to confirm. */
function StopButton() {
  const { data } = useNetwork();
  const [problem, setProblem] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);
  // Resume is not put in this spot, or a double click would stop and start again.
  if (data?.stopped) return <p className="font-bold">Everything is stopped</p>;
  const stop = async () => {
    if (stopping) return;
    // Shown at once, because a slow connection would otherwise look like nothing happened.
    setStopping(true);
    setProblem(null);
    setProblem(await act("/api/control", { action: "stopAll" }));
    setStopping(false);
    document.getElementById("stopped")?.focus();
  };
  return (
    <div className="text-right">
      <button type="button" data-tour="stop" className="button button-stop whitespace-nowrap" onClick={stop}>
        <span aria-live="polite">{stopping ? "Stopping..." : "Stop everything"}</span>
      </button>
      {problem && (
        <p role="alert" className="mt-1 text-note text-fail">
          Not stopped: {problem}
        </p>
      )}
    </div>
  );
}

export function Header() {
  return (
    <header className="relative border-b border-line bg-wall md:border-0">
      <div className="flex min-h-[68px] items-center justify-between px-4 md:px-5">
        <div className="flex items-center gap-10">
          <p className="text-section font-bold">Homeroom</p>
          <WideNav />
        </div>
        <PhoneNav />
        <div className="hidden md:block">
          <StopButton />
        </div>
      </div>
    </header>
  );
}

/** On a phone, who is working and how to stop them stay in reach of a thumb. */
export function PhoneBar() {
  const { data } = useNetwork();
  const onJobPage = usePathname() === "/";
  const ready = onJobPage && data?.job?.status === "ready" && !data.running && !data.stopped;
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex min-h-[72px] items-center justify-between gap-3 border-t border-ink bg-white px-4 py-3 md:hidden">
      {ready ? (
        <a href="#practice" className="link py-2">
          Review {data.job?.practice.length} questions
        </a>
      ) : (
        !data?.stopped && <p className="text-note font-bold">{data ? workingNow(data) : "Loading"}</p>
      )}
      <StopButton />
    </div>
  );
}
