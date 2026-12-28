"use client";

import type { ReactNode } from "react";
import { Panel, type PanelName } from "./panel";
import { Tray } from "./tray";

type Props = {
  panel: PanelName | null;
  openPanel: (name: PanelName | null) => void;
  showGuide?: () => void;
  /** What each panel shows. */
  sides: Record<PanelName, ReactNode>;
  children: ReactNode;
};

/** The whiteboard: a shiny surface in a metal frame, with the tray fixed along the bottom. */
export function Board({ panel, openPanel, showGuide, sides, children }: Props) {
  return (
    <div className="board flex min-h-0 grow flex-col">
      <div className="frame flex min-h-0 grow">
        <section
          aria-label="Whiteboard"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling area must be reachable by keyboard
          tabIndex={0}
          className="relative min-w-0 grow scroll-smooth md:overflow-y-auto md:overflow-x-hidden md:px-8 md:pb-12"
        >
          {children}
        </section>
        <Panel name={panel} close={() => openPanel(null)} sides={sides} />
      </div>
      <Tray panel={panel} openPanel={openPanel} showGuide={showGuide} />
    </div>
  );
}
