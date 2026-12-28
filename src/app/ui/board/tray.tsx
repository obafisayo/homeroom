"use client";

import type { ReactNode } from "react";
import { INK } from "./ink";
import type { Pen } from "./marks";
import type { PanelName } from "./panel";

export type Tool = "select" | "eraser" | Pen;

const LINE = "#14213D";
const Drawing = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 40 40" className="h-10 w-10" aria-hidden="true" stroke={LINE} strokeWidth="1.5">
    {children}
  </svg>
);
const Arrow = () => (
  <Drawing>
    <path d="M12 6 L12 31 L18 25.5 L22.5 35 L26.5 33 L22 24 L30 23.5 Z" fill="#fff" strokeLinejoin="round" />
  </Drawing>
);
/** A marker standing in the tray, tip up when it is in the teacher's hand and capped when it is not. */
const Marker = ({ pen, held }: { pen: Pen; held: boolean }) => (
  <Drawing>
    {held ? (
      <path d="M18 9 L20 3 L22 9 Z" fill={INK[pen]} stroke={INK[pen]} />
    ) : (
      <rect x="15" y="4" width="10" height="13" rx="2" fill={INK[pen]} stroke={INK[pen]} />
    )}
    {held && <path d="M16.5 15 L18 9 H22 L23.5 15 Z" fill="#fff" />}
    <rect x="15" y={held ? 15 : 17} width="10" height={held ? 23 : 21} fill="#fff" />
    <rect x="15" y="27" width="10" height="6" fill={INK[pen]} stroke="none" />
  </Drawing>
);
const Eraser = () => (
  <Drawing>
    <rect x="5" y="12" width="30" height="11" rx="2" fill="#fff" />
    <rect x="5" y="23" width="30" height="7" fill="#4A5875" />
  </Drawing>
);
const NotePad = () => (
  <Drawing>
    <path d="M8 7 H32 V26 L25 33 H8 Z" fill="#CFE3F7" />
    <path d="M32 26 H25 V33" fill="none" />
  </Drawing>
);

const Ruler = () => (
  <Drawing>
    <rect x="3" y="14" width="34" height="12" fill="#fff" />
    <path d="M9 14v5M15 14v7M21 14v5M27 14v7M33 14v5" />
  </Drawing>
);
const Speech = () => (
  <Drawing>
    <path d="M5 7H35V27H19L12 34V27H5Z" fill="#fff" strokeLinejoin="round" />
    <path d="M11 14H29M11 20H24" />
  </Drawing>
);
const Magnet = () => (
  <Drawing>
    <rect x="3" y="12" width="34" height="16" rx="8" fill="#fff" />
    <circle cx="11" cy="20" r="3.5" fill={LINE} />
    <path d="M26 15.5V24.5M21.5 20H30.5" />
  </Drawing>
);
const PANEL_BUTTONS: { name: PanelName; label: string; icon: ReactNode }[] = [
  { name: "rule", label: "Test a rule", icon: <Ruler /> },
  { name: "ask", label: "Ask", icon: <Speech /> },
  { name: "invite", label: "Invite", icon: <Magnet /> },
];

function TrayButton(props: {
  label: string;
  held?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const { label, held, disabled, onClick, children } = props;
  return (
    <button
      type="button"
      aria-pressed={held}
      disabled={disabled}
      onClick={onClick}
      className={`flex min-w-[60px] flex-col items-center rounded px-1 pb-1 pt-2 text-note disabled:opacity-40 ${held ? "bg-white font-bold" : "hover:bg-[#E8EBEF]"}`}
    >
      {children}
      {label}
    </button>
  );
}

const PENS: { pen: Pen; label: string }[] = [
  { pen: "black", label: "Black" },
  { pen: "blue", label: "Blue" },
  { pen: "red", label: "Red" },
];

type Props = {
  tool: Tool;
  pick: (tool: Tool) => void;
  addNote: () => void;
  undo: () => void;
  canUndo: boolean;
  zoom: number;
  zoomBy: (factor: number) => void;
  fit: () => void;
  panel: PanelName | null;
  openPanel: (name: PanelName | null) => void;
};

/** The ledge under the board, where the pens and the eraser are kept. Hidden on a phone, where the board is a list. */
export function Tray({ tool, pick, addNote, undo, canUndo, zoom, zoomBy, fit, panel, openPanel }: Props) {
  const plain = "min-h-11 rounded px-3 hover:bg-[#E8EBEF] disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div
      role="toolbar"
      aria-label="Whiteboard tools"
      className="hidden shrink-0 items-center gap-1 border-t-2 border-[#8D96A5] bg-metal px-4 py-1 md:flex"
    >
      <TrayButton label="Select" held={tool === "select"} onClick={() => pick("select")}>
        <Arrow />
      </TrayButton>
      {PENS.map(({ pen, label }) => (
        <TrayButton key={pen} label={label} held={tool === pen} onClick={() => pick(pen)}>
          <Marker pen={pen} held={tool === pen} />
        </TrayButton>
      ))}
      <TrayButton label="Eraser" held={tool === "eraser"} onClick={() => pick("eraser")}>
        <Eraser />
      </TrayButton>
      <TrayButton label="Note" onClick={addNote}>
        <NotePad />
      </TrayButton>
      <button type="button" className={plain} disabled={!canUndo} onClick={undo}>
        Undo
      </button>
      <span aria-hidden="true" className="mx-2 h-14 w-0.5 bg-[#8D96A5]" />
      {PANEL_BUTTONS.map(({ name, label, icon }) => (
        <TrayButton
          key={name}
          label={label}
          held={panel === name}
          onClick={() => openPanel(panel === name ? null : name)}
        >
          {icon}
        </TrayButton>
      ))}
      <div className="ml-auto flex items-center">
        <button type="button" className={plain} aria-label="Zoom out" onClick={() => zoomBy(1 / 1.2)}>
          <span className="text-section font-bold">{"\u2212"}</span>
        </button>
        <span aria-live="polite" className="w-12 text-center text-note tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <button type="button" className={plain} aria-label="Zoom in" onClick={() => zoomBy(1.2)}>
          <span className="text-section font-bold">+</span>
        </button>
        <button type="button" className={plain} onClick={fit}>
          See the whole board
        </button>
      </div>
    </div>
  );
}
