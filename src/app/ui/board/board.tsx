"use client";

import type { ReactNode } from "react";
import { Panel, type PanelName } from "./panel";
import { Tray } from "./tray";

type Props = {
  panel: PanelName | null;
  openPanel: (name: PanelName | null) => void;
  /** What the open panel shows. */
  side: ReactNode;
  children: ReactNode;
};

/** The whiteboard: an ordinary page in a metal frame, with the tools on the ledge below. */
export function Board({ panel, openPanel, side, children }: Props) {
  return (
    <div className="board flex min-h-0 grow flex-col md:border-[10px] md:border-b-0 md:border-metal">
      <div className="flex min-h-0 grow">
        <section
          aria-label="Whiteboard"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling area must be reachable by keyboard
          tabIndex={0}
          className="relative min-w-0 grow md:overflow-y-auto md:p-8"
        >
          {children}
        </section>
        {panel && (
          <Panel name={panel} close={() => openPanel(null)}>
            {side}
          </Panel>
        )}
      </div>
      <Tray panel={panel} openPanel={openPanel} />
    </div>
  );
}
