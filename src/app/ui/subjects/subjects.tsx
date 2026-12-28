"use client";

import Link from "next/link";
import { useState } from "react";
import { TASK_SKILLS, type TaskSkill } from "@/core/schemas";
import { TASK_ICON } from "../board/icons";
import { act, type Task, useNetwork, useTasks } from "../network";
import { DOING } from "../words";
import { LessonResult } from "./lesson";
import { MathsForm } from "./maths-form";
import { PhotoResult } from "./photo";
import { PosterResult } from "./poster";

const ASK: Record<TaskSkill, { name: string; about: string; button: string }> = {
  maths: {
    name: "Harder maths",
    about: "30 made-up students share a mistake, at any level from JSS1 to JUPEB direct entry.",
    button: "Make a maths class",
  },
  design: {
    name: "Design",
    about: "Two posters for a school event. You pick the one you like.",
    button: "Ask for posters",
  },
  edit_image: {
    name: "Image editing",
    about: "A badly lit photo, cropped and lit for one use.",
    button: "Ask for an edit",
  },
  science: {
    name: "Science",
    about: "30 made-up students share a mistake with speed, density or force.",
    button: "Make a science class",
  },
  english: {
    name: "English",
    about: "30 made-up students share a mistake with past tense or plurals.",
    button: "Make an English class",
  },
};

/** What a person can also do by hand. */
const OWN: Partial<Record<TaskSkill, { href: string; text: string }>> = {
  design: { href: "/subjects/poster", text: "Make my own poster" },
  edit_image: { href: "/subjects/photo", text: "Edit my own photo" },
};

/** Who tried, what the network decided, and why. */
function Tries({ tries }: Pick<Task, "tries">) {
  const verdict = (status: string) => {
    if (status === "PASSED") return <strong className="text-pass">Passed</strong>;
    if (status === "FAILED" || status === "EXPIRED") return <strong className="text-fail">Failed</strong>;
    return <strong>{status === "CANCELLED" ? "Did not finish" : "Working"}</strong>;
  };
  return (
    <ul className="mt-2">
      {tries.map(({ id, name, status, why, points, trust }) => (
        <li key={id}>
          {name}: {verdict(status)}
          {why && `. ${why}`}
          {points !== null &&
            (points === 0
              ? ". No change in trust"
              : `. Trust ${points > 0 ? "up" : "down"} ${Math.abs(points)}, now ${trust}`)}
          .
        </li>
      ))}
    </ul>
  );
}

function TaskCard({ task }: { task: Task }) {
  const { result, tries, status, problem, id } = task;
  const working = status === "open" ? tries.at(-1) : undefined;
  return (
    <li className="border-t-2 border-ink py-6">
      <h2 className="font-hand text-[25px] leading-8">
        {result.kind === "design"
          ? `Posters for ${result.words.title}`
          : result.kind === "edit_image"
            ? result.own
              ? "Your own photo"
              : `A photo for ${result.use}`
            : result.title}
      </h2>
      <div aria-live="polite">
        <Tries tries={tries} />
        {working && !problem && (
          <p className="mt-1">
            {working.name} {DOING[result.kind]}. This takes up to two minutes.
          </p>
        )}
        {problem && <p className="mt-1 text-fail">{problem}</p>}
        {!problem && (status === "failed" || status === "cancelled") && (
          <p className="mt-1">No specialist finished this one. Ask again for a new one.</p>
        )}
      </div>
      {result.kind === "design" && <PosterResult jobId={id} result={result} />}
      {result.kind === "edit_image" && <PhotoResult jobId={id} result={result} />}
      {result.kind !== "design" && result.kind !== "edit_image" && <LessonResult result={result} />}
    </li>
  );
}

export function Subjects() {
  const { data, error } = useTasks();
  const { data: network } = useNetwork();
  const [asking, setAsking] = useState<TaskSkill | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const ask = async (skill: TaskSkill) => {
    setAsking(skill);
    setProblem(await act("/api/tasks", { skill }));
    setAsking(null);
  };
  const off = !data?.live || Boolean(network?.stopped) || asking !== null;
  return (
    <>
      <ul className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
        {TASK_SKILLS.map((skill) => (
          <li key={skill} className="flex flex-col items-start">
            {TASK_ICON[skill]}
            <h2 className="mt-1 font-bold">{ASK[skill].name}</h2>
            <p className="mb-3 max-w-[24em] grow">{ASK[skill].about}</p>
            {skill === "maths" ? (
              <MathsForm off={off} />
            ) : (
              <button type="button" className="button" disabled={off} onClick={() => ask(skill)}>
                {asking === skill ? "Asking" : ASK[skill].button}
              </button>
            )}
            {OWN[skill] && (
              <Link className="link mt-2 py-1" href={OWN[skill].href}>
                {OWN[skill].text}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <div aria-live="polite" className="mt-4">
        {problem && <p className="text-fail">{problem}</p>}
        {error && <p className="text-fail">{error.message}</p>}
        {data && !data.live && (
          <p>This copy has no AI key, so specialists cannot work here. The Job page uses saved answers.</p>
        )}
        {network?.stopped && <p>Everything is stopped. Resume on the Job page first.</p>}
        {data && data.waiting.length > 0 && (
          <p>Waiting their turn: {data.waiting.map(({ skill }) => ASK[skill].name).join(", ")}.</p>
        )}
      </div>
      <ul className="mt-6">
        {data?.tasks.map((task) => (
          <TaskCard key={task.id} task={task} />
        ))}
      </ul>
      {data?.tasks.length === 0 && data.live && <p>Nothing here yet. Ask for something above.</p>}
    </>
  );
}
