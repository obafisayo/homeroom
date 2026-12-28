"use client";

import type { ReactNode } from "react";
import { PANEL_TITLE, type PanelName } from "./panel";

const INK = "#14213D";
const Drawing = ({ children }: { children: ReactNode }) => (
  <svg
    viewBox="0 0 40 40"
    className="h-10 w-10"
    aria-hidden="true"
    stroke={INK}
    strokeWidth="1.5"
    fill="#fff"
  >
    {children}
  </svg>
);
const ICONS: Record<PanelName, ReactNode> = {
  pin: (
    <Drawing>
      <rect x="6" y="11" width="28" height="24" />
      <path d="M12 21H28M12 27H22" />
      <circle cx="20" cy="9" r="5" fill="#1F4FBF" stroke="#1F4FBF" />
    </Drawing>
  ),
  rule: (
    <Drawing>
      <rect x="3" y="14" width="34" height="12" />
      <path d="M9 14v5M15 14v7M21 14v5M27 14v7M33 14v5" />
    </Drawing>
  ),
  ask: (
    <Drawing>
      <path d="M5 7H35V27H19L12 34V27H5Z" strokeLinejoin="round" />
      <path d="M11 14H29M11 20H24" />
    </Drawing>
  ),
  stress: (
    <Drawing>
      <rect x="9" y="22" width="22" height="7" />
      <path d="M16 22V14a4 5 0 1 1 8 0V22Z" />
      <path d="M7 34H33" stroke="#B3261E" strokeWidth="3" />
    </Drawing>
  ),
  invite: (
    <Drawing>
      <rect x="3" y="12" width="34" height="16" rx="8" />
      <circle cx="11" cy="20" r="3.5" fill={INK} />
      <path d="M26 15.5V24.5M21.5 20H30.5" />
    </Drawing>
  ),
};

type Props = { panel: PanelName | null; openPanel: (name: PanelName | null) => void };

/** The ledge under the board, where the tools are kept. On a phone it sits above the board as plain links. */
export function Tray({ panel, openPanel }: Props) {
  return (
    <div
      role="toolbar"
      aria-label="Whiteboard tools"
      className="hidden shrink-0 items-center gap-2 border-t-2 border-[#8D96A5] bg-metal px-4 py-1 md:flex"
    >
      {(Object.keys(ICONS) as PanelName[]).map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={panel === name}
          onClick={() => openPanel(panel === name ? null : name)}
          className={`flex min-w-[104px] flex-col items-center rounded px-2 pb-1 pt-2 text-note ${panel === name ? "bg-white font-bold" : "hover:bg-[#E8EBEF]"}`}
        >
          {ICONS[name]}
          {PANEL_TITLE[name]}
        </button>
      ))}
    </div>
  );
}

export function PhoneTools({ openPanel }: Pick<Props, "openPanel">) {
  return (
    <div className="mb-4 flex flex-wrap gap-x-6 md:hidden">
      {(Object.keys(ICONS) as PanelName[]).map((name) => (
        <button key={name} type="button" className="link min-h-11" onClick={() => openPanel(name)}>
          {PANEL_TITLE[name]}
        </button>
      ))}
    </div>
  );
}
