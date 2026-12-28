import Link from "next/link";
import { BOARDS, SUBJECTS, type Subject } from "@/core/subjects/boards";
import { SUBJECT } from "../subjects/words";
import { PAGE_ICON, SKILL_ICON } from "./icons";

const TABS = [
  { key: null, href: "/", name: "Job", icon: PAGE_ICON["/"] },
  ...SUBJECTS.map((key) => ({
    ...{ key, href: `/subjects/${key}`, name: SUBJECT[key].name },
    icon: SKILL_ICON[BOARDS[key][0]],
  })),
];

/** Every board, one press apart. `here` is null on the Job board. */
export const Tabs = ({ here }: { here: Subject | null }) => (
  <nav aria-label="Boards" data-tour="tabs" className="mt-6 border-b-2 border-ink">
    <ul className="flex flex-wrap gap-x-7">
      {TABS.map(({ key, href, name, icon }) => (
        <li key={href}>
          <Link
            href={href}
            aria-current={key === here ? "page" : undefined}
            className={`flex min-h-11 items-center gap-2 font-hand text-[20px] ${key === here ? "underline decoration-[3px] underline-offset-8" : "text-action"}`}
          >
            {icon}
            {name}
          </Link>
        </li>
      ))}
    </ul>
  </nav>
);
