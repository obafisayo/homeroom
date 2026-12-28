import { useEffect, useRef, useState } from "react";
import type { BoardView } from "@/hub/view-board";
import { SKILL_ICON } from "./icons";
import { MAGNET } from "./wires";

type Agent = BoardView["agents"][number];

/** The last change in trust, shown for a moment beside the number. */
function useGain(trust: number): number {
  const before = useRef(trust);
  const [gain, setGain] = useState(0);
  useEffect(() => {
    const change = trust - before.current;
    before.current = trust;
    if (change === 0) return;
    setGain(change);
    const timer = setTimeout(() => setGain(0), 2200);
    return () => clearTimeout(timer);
  }, [trust]);
  return gain;
}

type MagnetProps = { agent: Agent; working: boolean; seen: boolean; look: (() => void) | null };

function Magnet({ agent: { name, trust, status, skills }, working, seen, look }: MagnetProps) {
  const gain = useGain(trust);
  const said =
    status === "active"
      ? `Trust ${trust}`
      : status === "paused"
        ? `Paused, ${trust}`
        : `Quarantine, ${trust}`;
  return (
    <li className="relative shrink-0" style={{ width: MAGNET.width, height: MAGNET.height }}>
      <button
        type="button"
        disabled={!look}
        aria-pressed={seen}
        title={look ? `See what ${name} sees` : undefined}
        onClick={look ?? undefined}
        className={`magnet ${status === "active" ? "" : "magnet-off"} ${seen ? "magnet-seen" : ""}`}
      >
        {SKILL_ICON[skills[0]]}
        <span className="min-w-0 text-left leading-5">
          <strong className="block truncate">{name}</strong>
          <span className="block truncate text-note">{said}</span>
        </span>
      </button>
      {working && (
        <svg viewBox="0 0 150 76" className="circled" aria-hidden="true">
          <path pathLength={1} d="M24 8C70-1 140 2 146 34c4 34-46 38-82 37C28 71 2 62 4 36 6 14 44 4 92 5" />
        </svg>
      )}
      {gain !== 0 && (
        <strong aria-hidden="true" className={`gain ${gain > 0 ? "text-pass" : "text-fail"}`}>
          {gain > 0 ? `+${gain}` : gain}
        </strong>
      )}
    </li>
  );
}

type Props = {
  agents: Agent[];
  working: string | null;
  viewer: string | null;
  /** Null until there is a task to look at. */
  look: ((agentId: string | null) => void) | null;
};

/** Each agent is a name magnet. Pressing one shows the board through its eyes. */
export const Magnets = ({ agents, working, viewer, look }: Props) => (
  <ul className="flex" style={{ gap: MAGNET.gap }} aria-label="Agents on the network">
    {agents.map((agent) => (
      <Magnet
        key={agent.id}
        agent={agent}
        working={agent.name === working}
        seen={agent.id === viewer}
        look={look && (() => look(agent.id === viewer ? null : agent.id))}
      />
    ))}
  </ul>
);
