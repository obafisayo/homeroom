"use client";

import Link from "next/link";
import { useState } from "react";
import type { TaskSkill } from "@/core/schemas";
import { TASK_ICON } from "../board/icons";
import { InvitePanel } from "../board/invite-panel";
import { act, type Task, useNetwork, useTasks } from "../network";
import { DOING } from "../words";
import { ClassForm } from "./class-form";
import { LessonResult } from "./lesson";
import { PhotoResult } from "./photo";
import { PosterResult } from "./poster";
import { TaskTools } from "./task-tools";

const ASK: Record<TaskSkill, { name: string; about: string; button: string }> = {
  maths: {
    name: "Harder maths",
    about: "Any level from JSS1 to JUPEB direct entry.",
    button: "Make a maths class",
  },
  design_class: {
    name: "Design",
    about: "Margins, columns, spacing, resizing and readable contrast.",
    button: "Make a design class",
  },
  photo_class: {
    name: "Photo editing",
    about: "Brightness, contrast, cropping and printing size.",
    button: "Make a photo class",
  },
  science: { name: "Science", about: "Speed, density or force.", button: "Make a science class" },
  english: { name: "English", about: "Past tense or plurals.", button: "Make an English class" },
  design: {
    name: "Posters",
    about: "An agent designs two posters for a school event. You pick the one you like.",
    button: "Ask for posters",
  },
  edit_image: {
    name: "Photos",
    about: "An agent crops and lights a badly lit photo for one use.",
    button: "Ask for an edit",
  },
};
const GROUPS: { title: string; about: string; skills: TaskSkill[] }[] = [
  {
    title: "Find what a class gets wrong",
    about:
      "30 made-up students share one hidden mistake. An agent finds it, and you see the right way to do it.",
    skills: ["maths", "design_class", "photo_class", "science", "english"],
  },
  {
    title: "Ask for finished work",
    about: "An agent makes it, and code measures it.",
    skills: ["design", "edit_image"],
  },
];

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
      <TaskTools task={task} />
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
  const card = (skill: TaskSkill) => {
    const { name, about, button } = ASK[skill];
    const formula = data?.topics.find((topic) => topic.skill === skill)?.skill;
    return (
      <li key={skill} className="flex flex-col items-start">
        {TASK_ICON[skill]}
        <h3 className="mt-1 font-bold">{name}</h3>
        <p className="mb-3 max-w-[24em] grow">{about}</p>
        {formula ? (
          <ClassForm skill={formula} button={button} off={off} />
        ) : (
          <button type="button" className="button" disabled={off} onClick={() => ask(skill)}>
            {asking === skill ? "Asking" : button}
          </button>
        )}
        {OWN[skill] && (
          <Link className="link mt-2 py-1" href={OWN[skill].href}>
            {OWN[skill].text}
          </Link>
        )}
      </li>
    );
  };
  const off = !data?.live || Boolean(network?.stopped) || asking !== null;
  return (
    <>
      {GROUPS.map(({ title, about, skills }) => (
        <section key={title} className="mt-8">
          <h2 className="font-hand text-[25px] leading-8">{title}</h2>
          <p className="max-w-[46em]">{about}</p>
          <ul className="mt-4 grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">{skills.map(card)}</ul>
        </section>
      ))}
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
      {network && (
        <details className="mt-6 max-w-[34em]">
          <summary className="link cursor-pointer py-2">Invite an agent</summary>
          <InvitePanel state={network} subjects />
        </details>
      )}
      <ul className="mt-6">
        {data?.tasks.map((task) => (
          <TaskCard key={task.id} task={task} />
        ))}
      </ul>
      {data?.tasks.length === 0 && data.live && <p>Nothing here yet. Ask for something above.</p>}
    </>
  );
}
