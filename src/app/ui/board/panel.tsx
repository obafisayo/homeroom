"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

export type PanelName = "pin" | "rule" | "ask" | "stress" | "invite";
export const PANEL_TITLE: Record<PanelName, string> = {
  pin: "Pin a task",
  rule: "Test a rule",
  ask: "Ask an agent",
  stress: "Stress test",
  invite: "Invite an agent",
};
const SLIDE_MS = 280;

type Props = { name: PanelName | null; close: () => void; sides: Record<PanelName, ReactNode> };

/** Slides in beside the board, so nothing on the board is covered. On a phone it rises over the lower half. */
export function Panel({ name, close, sides }: Props) {
  // Keeps the last panel on screen while it slides away.
  const [shown, setShown] = useState(name);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (name) return setShown(name);
    const timer = setTimeout(() => setShown(null), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [name]);
  useEffect(() => {
    if (shown) title.current?.focus({ preventScroll: true });
  }, [shown]);
  if (!shown) return null;
  return (
    <aside
      aria-labelledby="panel-title"
      inert={!name}
      onKeyDown={(event) => event.key === "Escape" && close()}
      className={`side ${name ? "" : "side-away"}`}
    >
      <div className="side-sheet">
        <div className="mb-3 flex items-center justify-between">
          <h2
            id="panel-title"
            ref={title}
            tabIndex={-1}
            className="font-hand text-[25px] leading-8 outline-none"
          >
            {PANEL_TITLE[shown]}
          </h2>
          <button type="button" className="link min-h-11 px-2" onClick={close}>
            Close
          </button>
        </div>
        <div key={shown} className="appear">
          {sides[shown]}
        </div>
      </div>
    </aside>
  );
}
