import type { BoardView } from "@/hub/view-board";

type Card = BoardView["cards"][number];
type Agent = BoardView["agents"][number];

// Fixed sizes, so a line's ends can be worked out without measuring the page.
export const PAPER = { width: 204, gap: 26, height: 150 };
export const MAGNET = { width: 142, gap: 18, height: 66 };
export const WIRES = 104;
export const middle = (index: number, { width, gap }: { width: number; gap: number }) =>
  index * (width + gap) + width / 2;

/** The three markers on the tray use the same colours, so they explain these lines. */
export const MARKER = { working: "#1F4FBF", done: "#232A36", failed: "#B3261E" };

type Props = { card: Card; cardIndex: number; agents: Agent[] };

/** Marker lines the network drew. Solid for an agent it hired, in order. Crossed out for one it passed over. */
export function Wires({ card, cardIndex, agents }: Props) {
  const x1 = middle(cardIndex, PAPER);
  const at = (name: string) =>
    middle(
      agents.findIndex((agent) => agent.name === name),
      MAGNET,
    );
  const hired = new Set(card.hires.map((hire) => hire.name));
  const curve = (x2: number) => `M${x1} 2C${x1 + 5} ${WIRES * 0.62} ${x2 - 7} ${WIRES * 0.36} ${x2} ${WIRES}`;
  return (
    <g filter="url(#felt)" strokeLinecap="round" fill="none">
      {card.passedOver
        .filter(({ displayName }) => !hired.has(displayName))
        .map(({ displayName }) => {
          const x2 = at(displayName);
          return (
            <g key={`${card.id} ${displayName}`} stroke="#7C8AA5" className="appear">
              <path d={curve(x2)} strokeWidth="2.5" strokeDasharray="3 9" />
              <path d={`M${x2 - 8} ${WIRES - 27}l15 16m1 -15l-16 14`} strokeWidth="4" />
            </g>
          );
        })}
      {card.hires.map(({ contractId, name, status }, index) => {
        const x2 = at(name);
        const colour =
          status === "OFFERED" || status === "ACCEPTED"
            ? MARKER.working
            : status === "FAILED" || status === "EXPIRED"
              ? MARKER.failed
              : MARKER.done;
        return (
          <g key={contractId}>
            <path d={curve(x2)} pathLength={1} stroke={colour} strokeWidth="4.5" className="ink-line" />
            <g className="appear appear-late">
              <circle cx={x2} cy={WIRES - 20} r="12" fill={colour} />
              <text x={x2} y={WIRES - 14.5} textAnchor="middle" fill="#fff" fontSize="15" fontWeight="700">
                {index + 1}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
}

/** Roughens a stroke a little, like a felt tip on a shiny board. */
export const Felt = () => (
  <defs>
    <filter id="felt" x="-5%" y="-10%" width="110%" height="120%" filterUnits="objectBoundingBox">
      <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="4" />
      <feDisplacementMap in="SourceGraphic" scale="1.8" />
    </filter>
  </defs>
);
