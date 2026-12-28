"use client";

import { type ReactNode, useEffect, useRef } from "react";

export type PanelName = "pin" | "rule" | "ask" | "invite" | "stress";
export const PANEL_TITLE: Record<PanelName, string> = {
  pin: "Pin a task",
  rule: "Test a rule",
  ask: "Ask an agent",
  invite: "Invite an agent",
  stress: "Stress test",
};

/** Opens beside the board, so nothing on the board is covered. On a phone it slides over the lower half. */
export function Panel({
  name,
  close,
  children,
}: {
  name: PanelName;
  close: () => void;
  children: ReactNode;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: move the keyboard here each time another panel opens
  useEffect(() => title.current?.focus(), [name]);
  return (
    <aside
      aria-labelledby="panel-title"
      onKeyDown={(event) => event.key === "Escape" && close()}
      className="fixed inset-x-0 bottom-[72px] z-30 max-h-[65dvh] shrink-0 overflow-y-auto border-t-2 border-ink bg-white p-5 md:static md:max-h-none md:w-[380px] md:border-l-2 md:border-t-0 md:border-metal"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 id="panel-title" ref={title} tabIndex={-1} className="text-section font-bold outline-none">
          {PANEL_TITLE[name]}
        </h2>
        <button type="button" className="link min-h-11 px-2" onClick={close}>
          Close
        </button>
      </div>
      {children}
    </aside>
  );
}
