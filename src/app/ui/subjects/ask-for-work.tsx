"use client";

import Link from "next/link";
import { useState } from "react";
import type { TaskSkill } from "@/core/schemas";
import { BOARDS, type Subject } from "@/core/subjects/boards";
import { FORMULA_SKILLS } from "@/core/subjects/maths";
import { act } from "../network";
import { ClassForm } from "./class-form";
import { ASK, OWN } from "./words";

type Props = { subject: Subject; off: boolean; made: () => void };

/** The Pin tool of a subject's board. The person chooses the work, and the network chooses the agent. */
export function AskForWork({ subject, off, made }: Props) {
  const [asking, setAsking] = useState<TaskSkill | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const ask = async (skill: TaskSkill) => {
    setAsking(skill);
    const failed = await act("/api/tasks", { skill });
    setProblem(failed);
    setAsking(null);
    if (!failed) made();
  };
  return (
    <ul className="grid gap-4">
      {BOARDS[subject].map((skill: TaskSkill) => {
        const { name, about, button } = ASK[skill];
        const formula = FORMULA_SKILLS.find((each) => each === skill);
        const own = OWN[skill];
        return (
          <li key={skill} className="border-2 border-ink p-4">
            <h3 className="font-hand text-[21px]">{name}</h3>
            <p className="mb-3 mt-1">{about}</p>
            {formula ? (
              <ClassForm skill={formula} button={button} off={off} made={made} />
            ) : (
              <button
                type="button"
                className="button"
                disabled={off || asking !== null}
                onClick={() => ask(skill)}
              >
                {asking === skill ? "Asking" : button}
              </button>
            )}
            {own && (
              <Link className="link mt-2 block w-fit py-1" href={own.href}>
                {own.text}
              </Link>
            )}
          </li>
        );
      })}
      {problem && (
        <li role="alert" className="text-fail">
          {problem}
        </li>
      )}
    </ul>
  );
}
