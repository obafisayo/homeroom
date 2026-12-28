"use client";

import { TOOL_ICON } from "./icons";
import { PANEL_TITLE, type PanelName } from "./panel";
import { MARKER } from "./wires";

type Props = {
  panel: PanelName | null;
  openPanel: (name: PanelName | null) => void;
  /** Only the Job page has a guide. */
  showGuide?: () => void;
};
const TOOLS = Object.keys(PANEL_TITLE) as PanelName[];

function Tools({ panel, openPanel, showGuide }: Props) {
  return (
    <>
      {TOOLS.map((name) => (
        <button
          key={name}
          type="button"
          data-tour={name}
          aria-pressed={panel === name}
          onClick={() => openPanel(panel === name ? null : name)}
          className="tool"
        >
          {TOOL_ICON[name]}
          {PANEL_TITLE[name]}
        </button>
      ))}
      {showGuide && (
        <button type="button" onClick={showGuide} className="tool">
          {TOOL_ICON.guide}
          Show me round
        </button>
      )}
    </>
  );
}

const KEY = [
  { colour: MARKER.working, means: "Working" },
  { colour: MARKER.done, means: "Done" },
  { colour: MARKER.failed, means: "Failed" },
];

/** The tray under the board. The markers lying on it are the key to the lines above. */
export function Tray(props: Props) {
  return (
    <div className="tray hidden shrink-0 items-end justify-between gap-6 px-5 md:flex">
      <div role="toolbar" aria-label="Whiteboard tools" className="flex">
        <Tools {...props} />
      </div>
      <ul aria-label="What the line colours mean" className="hidden gap-5 pb-3 lg:flex">
        {KEY.map(({ colour, means }) => (
          <li key={means} className="text-center text-note">
            <svg viewBox="0 0 92 16" className="h-4 w-[92px]" aria-hidden="true">
              <path d="M2 6.5 9 4v8L2 9.500Z" fill={colour} />
              <rect x="9" y="2" width="25" height="12" rx="2" fill={colour} />
              <rect x="34" y="1" width="56" height="14" rx="3" fill="#fff" stroke="#7F8894" />
              <path d="M42 8h34" stroke={colour} strokeWidth="3" />
            </svg>
            <span className="block">{means}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const PhoneTools = (props: Props) => (
  <div
    role="toolbar"
    aria-label="Whiteboard tools"
    className="tray -mx-4 -mt-6 grid grid-cols-3 px-2 md:hidden"
  >
    <Tools {...props} />
  </div>
);
