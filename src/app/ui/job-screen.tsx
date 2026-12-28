"use client";

import { useRef, useState } from "react";
import type { Skill } from "@/core/schemas";
import type { JobView } from "@/hub/view";
import { AskPanel, canAnswer } from "./board/ask-panel";
import { Board } from "./board/board";
import { Evidence } from "./board/evidence";
import { JOB_GUIDE } from "./board/guides";
import { InvitePanel } from "./board/invite-panel";
import { LensPicker, LensView } from "./board/lens";
import type { PanelName } from "./board/panel";
import { PinPanel } from "./board/pin-panel";
import { RulePanel } from "./board/rule-panel";
import { Stamps } from "./board/stamps";
import { Start } from "./board/start";
import { StressPanel } from "./board/stress-panel";
import { Tabs } from "./board/tabs";
import { Tour, useTour } from "./board/tour";
import { PhoneTools } from "./board/tray";
import { Wipe } from "./board/wipe";
import { ClassTable } from "./class-table";
import { Leftovers } from "./leftovers";
import { Mistake } from "./mistake";
import { act, useNetwork } from "./network";
import { Practice } from "./practice";
import { Team } from "./team";
import { TieBreaker } from "./tie-breaker";
import { Truth } from "./truth";
import { useJustChanged } from "./use-just-changed";

/** The heading before a rule has passed: what is known so far, and why nothing is marked. */
function NoMistakeYet({ job }: { job: JobView }) {
  const [title, text] =
    job.status === "open"
      ? [
          "Looking for the mistake this class is making",
          "Not known yet. Nothing is marked until a rule passes the hub's own test.",
        ]
      : job.status === "stopped"
        ? ["Stopped before the mistake was found", "You can pin this class again at any time."]
        : [
            "No shared mistake was found",
            "No rule explained enough of the wrong answers, so nothing is shown.",
          ];
  return (
    <>
      <h1 className="font-hand text-[34px] leading-10">{title}</h1>
      <p className="mt-3 max-w-[36em]">{text}</p>
    </>
  );
}

export function JobScreen() {
  const [picked, setPicked] = useState<string | null>(null);
  const { data: state, error } = useNetwork(picked);
  const [viewer, setViewer] = useState<string | null>(null);
  const lensArea = useRef<HTMLDivElement>(null);
  const tour = useTour();
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const job = state?.job ?? null;
  const justFound = useJustChanged(job?.id ?? "", job?.mistake ? "found" : "looking");

  if (!state)
    return error ? (
      <p role="alert" className="p-10 text-section">
        {error.message} Trying again.
      </p>
    ) : (
      <p className="p-10 text-section text-quiet">Loading the board.</p>
    );

  const mistake = job?.mistake;
  const askAbout = (skill: Skill) => {
    setAsking(canAnswer(job).findLast((member) => member.skill === skill)?.contractId ?? null);
    setPanel("ask");
  };
  const sides = {
    pin: <PinPanel state={state} />,
    rule: <RulePanel key={job?.id} job={job} />,
    ask: <AskPanel state={state} job={job} chosen={asking} choose={setAsking} />,
    invite: <InvitePanel state={state} />,
    stress: <StressPanel state={state} />,
  };
  const finder = job?.team.find((m) => m.skill === "diagnose" && m.status === "PASSED")?.name ?? "the agent";
  return (
    <>
      {error && (
        <p role="alert" className="m-3 border-2 border-fail p-3 text-fail">
          {error.message} This page may be out of date.
        </p>
      )}
      {tour.open && (
        <Tour
          steps={JOB_GUIDE}
          close={tour.close}
          pinForYou={
            state.board.cards.length + state.queue.length === 0 && !state.stopped
              ? () => act("/api/jobs", { classNumbers: [1] })
              : null
          }
        />
      )}
      <Board panel={panel} openPanel={setPanel} showGuide={tour.show} sides={sides}>
        <PhoneTools panel={panel} openPanel={setPanel} showGuide={tour.show} />
        <Evidence
          state={state}
          chosen={job?.id ?? null}
          pick={setPicked}
          viewer={viewer}
          look={(agentId) => {
            setViewer(agentId);
            if (agentId) lensArea.current?.scrollIntoView({ block: "start" });
          }}
          openPin={() => setPanel("pin")}
        />
        <Tabs here={null} />
        {!job && state.queue.length === 0 && <Start open={() => setPanel("pin")} showGuide={tour.show} />}
        <Stamps stamps={state.stamps} />
        {job && (
          <div ref={lensArea} className="tape-line mt-8 scroll-mt-4 pt-8">
            <LensPicker agents={state.board.agents} viewer={viewer} choose={setViewer} />
          </div>
        )}
        {job && viewer && (
          <Wipe view={`${job.id} ${viewer}`}>
            <LensView jobId={job.id} agentId={viewer} />
          </Wipe>
        )}
        {job && !viewer && (
          <Wipe view={job.id}>
            <div className="grid gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,1fr)_380px]">
              <div>
                {mistake ? (
                  <Mistake
                    mistake={mistake}
                    finder={finder}
                    ask={() => askAbout("diagnose")}
                    drawIt={justFound}
                    studentTotal={job.table.rows.length}
                  />
                ) : (
                  <NoMistakeYet job={job} />
                )}
                {job.truth && <Truth truth={job.truth} finder={mistake ? finder : null} />}
                {job.problem && (
                  <p role="alert" className="mt-4 text-fail">
                    This job could not finish. {job.problem}
                  </p>
                )}
              </div>
              <Team state={state} job={job} />
            </div>
            <div className="mt-10">
              <ClassTable table={job.table} found={mistake !== null} />
            </div>
            {mistake && (
              <div className="mt-12 grid gap-x-16 xl:grid-cols-2">
                <TieBreaker mistake={mistake} />
                <Leftovers mistake={mistake} />
              </div>
            )}
            <div className="mt-6">
              <Practice job={job} ask={() => askAbout("write_practice")} stopped={state.stopped !== null} />
            </div>
          </Wipe>
        )}
      </Board>
    </>
  );
}
