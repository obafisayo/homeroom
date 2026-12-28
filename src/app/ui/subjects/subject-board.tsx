"use client";

import Link from "next/link";
import { useState } from "react";
import { BOARDS, SUBJECTS, type Subject } from "@/core/subjects/boards";
import { Board } from "../board/board";
import { subjectGuide } from "../board/guides";
import { SKILL_ICON } from "../board/icons";
import { InvitePanel } from "../board/invite-panel";
import type { PanelName } from "../board/panel";
import { Rail } from "../board/rail";
import { Tour } from "../board/tour";
import { PhoneTools } from "../board/tray";
import { Wipe } from "../board/wipe";
import { useNetwork, useTasks } from "../network";
import { AskForWork } from "./ask-for-work";
import { Demo, SAMPLE } from "./demo";
import { TaskPaper, WaitingTask } from "./task-paper";
import { AskAbout, StressTest } from "./task-tools";
import { TaskWork } from "./task-work";
import { TestRule } from "./test-rule";
import { SUBJECT } from "./words";

const Tabs = ({ here }: { here: Subject }) => (
  <nav aria-label="Subjects" data-tour="tabs" className="mt-6 border-b-2 border-ink">
    <ul className="flex flex-wrap gap-x-7">
      {SUBJECTS.map((each) => (
        <li key={each}>
          <Link
            href={`/subjects/${each}`}
            aria-current={each === here ? "page" : undefined}
            className={`flex min-h-11 items-center gap-2 font-hand text-[20px] ${each === here ? "underline decoration-[3px] underline-offset-8" : "text-action"}`}
          >
            {SKILL_ICON[BOARDS[each][0]]}
            {SUBJECT[each].name}
          </Link>
        </li>
      ))}
    </ul>
  </nav>
);

/** One subject's own whiteboard. It works like the Job page: pin work, watch the network hire, see the result. */
export function SubjectBoard({ subject }: { subject: Subject }) {
  const { data, error } = useTasks(subject);
  const { data: network } = useNetwork();
  const [picked, setPicked] = useState<string | null>(null);
  const [touring, setTouring] = useState(false);
  const [panel, setPanel] = useState<PanelName | null>(null);
  if (!data || !network)
    return (
      <p role={error ? "alert" : undefined} className="p-10 text-section">
        {error ? `${error.message} Trying again.` : "Loading the board."}
      </p>
    );

  const { tasks, waiting, live, board } = data;
  const task = tasks.find(({ id }) => id === picked) ?? tasks[0];
  const { name, question, about } = SUBJECT[subject];
  const off = !live || network.stopped !== null;
  const why = network.stopped
    ? "Everything is stopped. Resume first."
    : live
      ? null
      : "This copy has no AI key, so agents cannot work here. The Job page uses saved answers.";
  const answered = task?.tries.findLast(({ status }) => status === "PASSED" || status === "FAILED");
  const isClass = task && task.result.kind !== "design" && task.result.kind !== "edit_image";
  const working = network.running ? (network.taskNow?.name ?? null) : null;
  const first = <p>Pin some work first. Then you can use this tool on it.</p>;
  const sides = {
    pin: (
      <>
        {why && <p className="mb-4">{why}</p>}
        <AskForWork subject={subject} off={off} made={() => setPicked(null)} />
      </>
    ),
    rule: !task ? (
      first
    ) : isClass ? (
      <TestRule key={task.id} task={task} />
    ) : (
      <p>Finished work has no mistake to look for. Choose a class on the board to test a rule.</p>
    ),
    ask: answered ? (
      <AskAbout key={answered.id} task={task} contractId={answered.id} name={answered.name} />
    ) : (
      first
    ),
    stress: (
      <StressTest skill={task?.result.kind ?? BOARDS[subject][0]} name={task?.tries[0]?.name ?? "An agent"} />
    ),
    invite: <InvitePanel state={network} skills={BOARDS[subject]} />,
  };
  const showGuide = () => setTouring(true);
  const openPin = () => setPanel("pin");
  return (
    <>
      {touring && <Tour steps={subjectGuide(subject)} close={() => setTouring(false)} />}
      <Board panel={panel} openPanel={setPanel} showGuide={showGuide} sides={sides}>
        <PhoneTools panel={panel} openPanel={setPanel} showGuide={showGuide} />
        <Rail
          board={board}
          chosen={task?.id ?? null}
          working={working}
          paper={({ id }) => {
            const its = tasks.find((each) => each.id === id);
            return its && <TaskPaper key={id} task={its} chosen={its === task} pick={() => setPicked(id)} />;
          }}
          waiting={waiting.map(({ id, skill }) => <WaitingTask key={id} skill={skill} />)}
          openPin={openPin}
          nobody="No agent has joined this board yet. Two specialists from different owners join when you pin the first work."
        />
        <Tabs here={subject} />
        {task ? (
          <Wipe view={task.id}>
            <TaskWork subject={subject} task={task} />
          </Wipe>
        ) : (
          <div className="mt-8 grid items-start gap-x-14 gap-y-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div className="max-w-[36em]">
              <h1 className="font-hand text-[34px] leading-[1.15] md:text-[42px]">{question}</h1>
              <p className="mt-3">
                {about} 30 made-up students share one hidden mistake. An agent finds it, code tests it, and
                the board shows the right way.
              </p>
              <button type="button" className="button mt-5" onClick={openPin}>
                Pin {name === "English" ? "an" : "a"}{" "}
                {name === "Harder maths" ? "maths" : name === "English" ? name : name.toLowerCase()} class
              </button>
              {why && <p className="mt-3">{why}</p>}
            </div>
            <Demo subject={subject} example={SAMPLE[subject]} />
          </div>
        )}
      </Board>
    </>
  );
}
