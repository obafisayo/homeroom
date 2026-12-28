import Link from "next/link";
import { BOARDS, SUBJECTS } from "@/core/subjects/boards";
import { TASK_ICON } from "../board/icons";
import { Demo, SAMPLE } from "./demo";
import { SUBJECT } from "./words";

/** The way in: one board for each subject, each showing the kind of mistake it finds. */
export const Subjects = () => (
  <ul className="mt-8 grid gap-x-12 gap-y-12 lg:grid-cols-2">
    {SUBJECTS.map((subject) => (
      <li key={subject} className="border-t-2 border-ink pt-4">
        <h2 className="font-hand text-[27px] leading-9">
          <Link
            data-tour="subject"
            href={`/subjects/${subject}`}
            className="flex w-fit items-center gap-3 text-action underline"
          >
            {TASK_ICON[BOARDS[subject][0]]}
            {SUBJECT[subject].name}
          </Link>
        </h2>
        <p className="mb-4 mt-1 max-w-[46em]">{SUBJECT[subject].about}</p>
        <Demo subject={subject} example={SAMPLE[subject]} />
      </li>
    ))}
  </ul>
);
