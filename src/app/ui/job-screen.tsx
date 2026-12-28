"use client";

import { useState } from "react";
import type { Skill } from "@/core/schemas";
import type { JobView } from "@/hub/view";
import { AskPanel, canAnswer } from "./board/ask-panel";
import { Area, Board } from "./board/board";
import { InvitePanel } from "./board/invite-panel";
import { Magnets } from "./board/magnets";
import { PANEL_TITLE, type PanelName } from "./board/panel";
import { RulePanel } from "./board/rule-panel";
import { ClassTable } from "./class-table";
import { Leftovers } from "./leftovers";
import { Mistake } from "./mistake";
import { moveFocus } from "./move-focus";
import { act, type State, useClass, useNetwork } from "./network";
import { Practice } from "./practice";
import { Team } from "./team";
import { TieBreaker } from "./tie-breaker";
import { useJustChanged } from "./use-just-changed";
import { CLASS_TOPIC } from "./words";

/** The heading before a rule has passed: what is known so far, and why nothing is marked. */
function NoMistakeYet({ job }: { job: JobView | null }) {
  const [title, text] =
    job === null
      ? [
          "What mistake is this class making?",
          "30 students took a quiz of 12 questions. Three AI agents, each with a different owner, will find the mistake they share, write practice for it and check it.",
        ]
      : job.status === "open"
        ? [
            "Looking for the mistake this class is making",
            "Not known yet. Nothing is marked until a rule passes the hub's own test.",
          ]
        : job.status === "stopped"
          ? ["Stopped before the mistake was found", "You can start this class again at any time."]
          : [
              "No shared mistake was found",
              "No rule explained enough of the wrong answers, so nothing is shown.",
            ];
  return (
    <>
      <h1 className="text-heading font-bold">{title}</h1>
      <p className="mt-3 max-w-[36em]">{text}</p>
    </>
  );
}

function ClassPicker(props: {
  state: State;
  chosen: number;
  busy: boolean;
  choose: (n: number | null) => void;
  requested: string[];
}) {
  const { state, chosen, busy, choose, requested } = props;
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const start = async () => {
    setStarting(true);
    const failed = await act("/api/jobs", { classNumber: chosen, requested });
    setProblem(failed);
    setStarting(false);
    if (failed) return;
    choose(null);
    moveFocus("status");
  };
  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-end gap-3">
        <label>
          <span className="block text-note">Class</span>
          <select
            name="class"
            value={chosen}
            disabled={busy}
            onChange={(event) => choose(Number(event.target.value))}
            className="mt-1 min-h-11 rounded border border-[#7C8AA5] bg-white px-3 disabled:bg-transparent disabled:text-quiet"
          >
            {state.classes.map(({ number, op }) => (
              <option key={number} value={number}>
                Class {number}, {CLASS_TOPIC[op]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="button" disabled={busy || starting} onClick={start}>
          Find the mistake
        </button>
      </div>
      {state.stopped && <p className="mt-2 text-note">Resume the network to start a job.</p>}
      {problem && (
        <p role="alert" className="mt-2 text-fail">
          {problem}
        </p>
      )}
    </div>
  );
}

export function JobScreen() {
  const { data: state, error } = useNetwork();
  const [chosen, setChosen] = useState<number | null>(null);
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [requested, setRequested] = useState<string[]>([]);
  // Picking another class shows that class, without the last job's result.
  const job = state?.job && (chosen === null || chosen === state.job.classNumber) ? state.job : null;
  const classNumber = chosen ?? state?.job?.classNumber ?? 1;
  const justFound = useJustChanged(job?.id ?? "", job?.mistake ? "found" : "looking");
  const preview = useClass(state && !job ? classNumber : null);

  if (!state)
    return error ? (
      <p role="alert" className="p-10 text-section">
        {error.message} Trying again.
      </p>
    ) : (
      <p className="p-10 text-section text-quiet">Loading the class.</p>
    );

  const table = job?.table ?? preview.data;
  const mistake = job?.mistake;
  const askAbout = (skill: Skill) => {
    setAsking(canAnswer(job).findLast((member) => member.skill === skill)?.contractId ?? null);
    setPanel("ask");
  };
  const op = state.classes.find((c) => c.number === classNumber)?.op ?? "+";
  const side = {
    rule: <RulePanel key={classNumber} classNumber={classNumber} op={op} />,
    ask: <AskPanel state={state} job={job} chosen={asking} choose={setAsking} />,
    invite: <InvitePanel state={state} requested={requested} request={setRequested} />,
  };
  return (
    <>
      {error && (
        <p role="alert" className="m-3 border-2 border-fail p-3 text-fail">
          {error.message} This page may be out of date.
        </p>
      )}
      <Board
        key={classNumber}
        classNumber={classNumber}
        panel={panel}
        openPanel={setPanel}
        side={panel && side[panel]}
      >
        <Area width={620}>
          {job && mistake ? (
            <Mistake
              mistake={mistake}
              finder={
                job.team.find((m) => m.skill === "diagnose" && m.status === "PASSED")?.name ?? "the agent"
              }
              ask={() => askAbout("diagnose")}
              drawIt={justFound}
              studentTotal={job.table.rows.length}
            />
          ) : (
            <NoMistakeYet job={job} />
          )}
          {job && state.problem && (
            <p role="alert" className="mt-4 text-fail">
              This job could not finish. {state.problem}
            </p>
          )}
          <ClassPicker
            state={state}
            chosen={classNumber}
            busy={state.running || state.stopped !== null}
            choose={setChosen}
            requested={requested}
          />
          <div className="mt-6 flex flex-wrap gap-x-6 md:hidden">
            {(["rule", "ask", "invite"] as const).map((name) => (
              <button key={name} type="button" className="link min-h-11" onClick={() => setPanel(name)}>
                {PANEL_TITLE[name]}
              </button>
            ))}
          </div>
          <div className="mt-8">
            <Team state={state} job={job} />
          </div>
        </Area>
        <Area width={1060}>
          {job && <Magnets state={state} skills={["diagnose"]} />}
          {table ? (
            <ClassTable table={table} found={mistake !== undefined && mistake !== null} />
          ) : (
            <p className="text-quiet">
              {preview.error ? preview.error.message : "Loading the class answers."}
            </p>
          )}
          {mistake && (
            <div className="mt-12 grid gap-x-16 md:grid-cols-2">
              <TieBreaker mistake={mistake} />
              <Leftovers mistake={mistake} />
            </div>
          )}
        </Area>
        {job && (
          <Area width={920}>
            <Magnets state={state} skills={["write_practice", "check_practice"]} />
            <Practice job={job} ask={() => askAbout("write_practice")} stopped={state.stopped !== null} />
          </Area>
        )}
      </Board>
    </>
  );
}
