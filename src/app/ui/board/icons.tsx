import type { ReactNode } from "react";
import type { Skill, TaskSkill } from "@/core/schemas";
import type { PanelName } from "./panel";

const INK = "#14213D";
const BLUE = "#1F4FBF";
const RED = "#B3261E";

const Tool = ({ children }: { children: ReactNode }) => (
  <svg
    viewBox="0 0 48 48"
    className="h-12 w-12"
    aria-hidden="true"
    stroke={INK}
    strokeWidth="1.75"
    strokeLinejoin="round"
    strokeLinecap="round"
    fill="none"
  >
    {children}
  </svg>
);

/** The things a teacher keeps on the tray, drawn as objects and not as symbols. */
export const TOOL_ICON: Record<PanelName | "guide", ReactNode> = {
  pin: (
    <Tool>
      <path d="M10 12 37 9l3 31-27 3Z" fill="#fff" />
      <path d="M17 24l16-2M18 30l16-2M18 36l9-1" stroke="#8D96A5" />
      <circle cx="24" cy="11" r="6.5" fill={BLUE} />
      <path d="M21 9.500a4 4 0 0 1 3-2" stroke="#fff" />
    </Tool>
  ),
  rule: (
    <Tool>
      <path d="M5 33 35 5l9 9.500L14 43Z" fill="#F0C987" />
      <path d="m11 28 4 4M16 23l6 6M22 18l4 4M27 12l6 6M32 8l4 4" />
    </Tool>
  ),
  ask: (
    <Tool>
      <path d="M5 9h38v24H24l-9 9v-9H5Z" fill="#fff" />
      <path d="M18.5 17.500c.5-5 10.5-5 10.5 0 0 4-5 3.5-5 7" stroke={BLUE} strokeWidth="3" />
      <path d="M24 28.700v.1" stroke={BLUE} strokeWidth="3.5" />
    </Tool>
  ),
  stress: (
    <Tool>
      <path d="M19 26c0-6-4-8-4-13a9 9 0 0 1 18 0c0 5-4 7-4 13Z" fill="#C98B5B" />
      <rect x="8" y="26" width="32" height="9" rx="1.5" fill="#fff" />
      <rect x="10" y="35" width="28" height="4" fill={RED} stroke={RED} />
      <path d="M7 44h34" stroke={RED} strokeWidth="2.5" strokeDasharray="7 3" />
    </Tool>
  ),
  invite: (
    <Tool>
      <rect x="4" y="14" width="40" height="22" rx="4" fill="#fff" />
      <path d="M4 21v-3a4 4 0 0 1 4-4h32a4 4 0 0 1 4 4v3Z" fill={BLUE} />
      <path d="M11 29h12" strokeWidth="2.5" />
      <path d="M34 24.500v8M30 28.500h8" stroke="#17693B" strokeWidth="3" />
    </Tool>
  ),
  guide: (
    <Tool>
      <path d="M22 6h4v38h-4Z" fill="#C98B5B" />
      <path d="M9 9h26l7 6-7 6H9Z" fill="#fff" />
      <path d="M39 24H14l-6 5 6 5h25Z" fill="#35669C" />
      <path d="M15 15h15" strokeWidth="2.5" />
      <path d="M19 29h14" stroke="#fff" strokeWidth="2.5" />
    </Tool>
  ),
};

const Small = ({ children }: { children: ReactNode }) => (
  <svg
    viewBox="0 0 20 20"
    className="h-5 w-5 shrink-0"
    aria-hidden="true"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    fill="none"
  >
    {children}
  </svg>
);

const SKILLS: Record<Exclude<Skill, "design_class" | "photo_class">, ReactNode> = {
  diagnose: (
    <Small>
      <circle cx="8.5" cy="8.5" r="5.5" />
      <path d="m13 13 5 5" />
    </Small>
  ),
  write_practice: (
    <Small>
      <path d="m3 17 1-4L14 3l3 3L7 16ZM12 5l3 3" />
    </Small>
  ),
  check_practice: (
    <Small>
      <path d="M17 9.500V17H3V3h9M6.5 9l3.5 3.500L18 4" />
    </Small>
  ),
  design: (
    <Small>
      <path d="M4 2h12v16H4ZM4 8h12M7 12h6" />
    </Small>
  ),
  edit_image: (
    <Small>
      <path d="M5 1v14h14M1 5h14v14" />
    </Small>
  ),
  maths: (
    <Small>
      <path d="M15 4V3H4l6 7-6 7h11v-1" />
    </Small>
  ),
  science: (
    <Small>
      <path d="M7 2h6M8 2v6L3 17h14L12 8V2" />
    </Small>
  ),
  english: (
    <Small>
      <path d="M10 5C8 3.500 5 3 2 3v13c3 0 6 .5 8 2 2-1.500 5-2 8-2V3c-3 0-6 .5-8 2ZM10 5v13" />
    </Small>
  ),
};

/** A class about design or photos has the same picture as the work itself. */
export const SKILL_ICON: Record<Skill, ReactNode> = {
  ...SKILLS,
  design_class: SKILLS.design,
  photo_class: SKILLS.edit_image,
};

/** Larger, for the Subjects page. */
const TASKS: Record<Exclude<TaskSkill, "design_class" | "photo_class">, ReactNode> = {
  design: (
    <Tool>
      <rect x="9" y="4" width="30" height="40" fill="#fff" />
      <path d="M9 4h30v15H9Z" fill={BLUE} />
      <path d="M15 27h18M15 33h12" strokeWidth="2.5" />
      <path d="M14 12h14" stroke="#fff" strokeWidth="3" />
    </Tool>
  ),
  edit_image: (
    <Tool>
      <path d="M12 3v33h33M3 12h33v33" strokeWidth="2.5" />
      <path d="M12 12h24v24H12Z" fill="#fff" />
      <path d="m12 32 8-9 6 6 4-4 6 6v5H12Z" fill="#35669C" />
      <circle cx="29" cy="18" r="2.500" fill="#F0C987" />
    </Tool>
  ),
  maths: (
    <Tool>
      <rect x="5" y="8" width="38" height="30" rx="1.5" fill="#35669C" />
      <path d="M20 15h-9l5 7.500-5 7.500h9" stroke="#fff" strokeWidth="2.5" />
      <path d="m27 18 8 9M35 18l-8 9" stroke="#fff" strokeWidth="2.5" />
      <path d="M3 40h42" strokeWidth="2.5" />
    </Tool>
  ),
  science: (
    <Tool>
      <path d="M18 5h12M20 5v13L8 39a3 3 0 0 0 3 4h26a3 3 0 0 0 3-4L28 18V5" fill="#fff" />
      <path d="M14 29h20l6 10a3 3 0 0 1-3 4H11a3 3 0 0 1-3-4Z" fill="#35669C" />
    </Tool>
  ),
  english: (
    <Tool>
      <path d="M24 12c-5-4-11-5-20-5v31c9 0 15 1 20 5 5-4 11-5 20-5V7c-9 0-15 1-20 5Z" fill="#fff" />
      <path d="M24 12v31M10 16c4 0 6 .5 9 2M10 24c4 0 6 .5 9 2M38 16c-4 0-6 .5-9 2M38 24c-4 0-6 .5-9 2" />
    </Tool>
  ),
};

export const TASK_ICON: Record<TaskSkill, ReactNode> = {
  ...TASKS,
  design_class: TASKS.design,
  photo_class: TASKS.edit_image,
};

export const PAGE_ICON: Record<string, ReactNode> = {
  "/subjects": (
    <Small>
      <path d="M3 3h6v6H3ZM11 11h6v6h-6ZM14 3l3.500 6h-7Z" />
      <circle cx="6" cy="14" r="3" />
    </Small>
  ),
  "/": (
    <Small>
      <path d="M2 3h16M5 3v13h10V3M8 8h4M8 12h4" />
    </Small>
  ),
  "/network": (
    <Small>
      <circle cx="10" cy="4" r="2.3" />
      <circle cx="4" cy="15" r="2.3" />
      <circle cx="16" cy="15" r="2.3" />
      <path d="M9 6.2 5 12.800M11 6.200l4 6.600M6.5 15h7" />
    </Small>
  ),
  "/attacks": (
    <Small>
      <path d="M8 11c0-3-2-3.5-2-6a4 4 0 0 1 8 0c0 2.5-2 3-2 6M4 11h12v3H4ZM4 18h12" />
    </Small>
  ),
  "/activity": (
    <Small>
      <path d="M3 5h.1M3 10h.1M3 15h.1M7 5h10M7 10h10M7 15h7" />
    </Small>
  ),
};

/** The felt eraser that wipes the board when the view changes. */
export const Eraser = () => (
  <svg viewBox="0 0 64 120" className="h-[120px] w-16" aria-hidden="true">
    <rect x="22" y="3" width="38" height="114" rx="6" fill="#26365C" />
    <rect x="28" y="10" width="7" height="100" rx="3" fill="#4A5875" />
    <rect x="4" y="5" width="20" height="110" rx="3" fill="#AEB6C2" />
    <path d="M9 9v102M14 9v102M19 9v102" stroke="#8D96A5" strokeWidth="1.5" />
  </svg>
);
