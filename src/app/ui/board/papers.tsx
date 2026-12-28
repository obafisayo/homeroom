import type { Op } from "@/core/questions";
import type { BoardView } from "@/hub/view-board";
import { CLASS_TOPIC, SIGN } from "../words";
import { PAPER } from "./wires";

type Card = BoardView["cards"][number];

function statusOf({ status, id }: Card, running: string | null): { text: string; colour: string } {
  if (id === running) return { text: "Working now", colour: "text-action" };
  switch (status) {
    case "ready":
      return { text: "Ready to approve", colour: "text-pass" };
    case "approved":
      return { text: "Approved", colour: "text-pass" };
    case "failed":
      return { text: "Failed", colour: "text-fail" };
    case "needs_human":
      return { text: "Needs you", colour: "text-ink" };
    case "stopped":
      return { text: "Stopped", colour: "text-ink" };
    case "cancelled":
      return { text: "Nothing found", colour: "text-ink" };
    default:
      return { text: "Not finished", colour: "text-ink" };
  }
}

export const Clip = () => (
  <span aria-hidden="true" className="clip">
    <span />
  </span>
);

/** Two blank fractions and the sign between them, so the topic can be seen without reading. */
const Blanks = ({ op }: { op: Op }) => (
  <svg
    viewBox="0 0 74 34"
    className="absolute bottom-3 right-3 h-7"
    aria-hidden="true"
    stroke="#8D96A5"
    fill="none"
  >
    <path d="M4 17h20M50 17h20" strokeWidth="2" />
    <path d="M9 2h10v10H9ZM9 22h10v10H9ZM55 2h10v10H55ZM55 22h10v10H55Z" strokeWidth="1.5" />
    <text x="37" y="25" textAnchor="middle" fontSize="24" fill="#4A5875" stroke="none">
      {SIGN[op]}
    </text>
  </svg>
);

type PaperProps = { card: Card; chosen: boolean; running: string | null; pick: () => void };

/** One class's quiz, clipped to the rail. */
export function Paper({ card, chosen, running, pick }: PaperProps) {
  const { text, colour } = statusOf(card, running);
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={pick}
      style={{ width: PAPER.width, height: PAPER.height }}
      className={`paper paper-drop ${chosen ? "paper-chosen" : ""}`}
    >
      <Clip />
      <span className="block font-hand text-[23px] leading-7">
        Class {card.classNumber}
        {card.edited > 0 && ", edited"}
        {card.isNew && ", new"}
      </span>
      <span className="block text-note">{CLASS_TOPIC[card.op]}</span>
      <strong key={text} className={`appear mt-1 block max-w-[92px] leading-5 ${colour}`}>
        {text}
      </strong>
      <Blanks op={card.op} />
    </button>
  );
}

export const WaitingPaper = ({ number, op }: { number: number; op: Op }) => (
  <div style={{ width: PAPER.width, height: PAPER.height }} className="paper paper-drop paper-waiting">
    <Clip />
    <span className="block font-hand text-[23px] leading-7">Class {number}</span>
    <span className="block text-note">{CLASS_TOPIC[op]}</span>
    <span className="mt-1 block max-w-[92px] leading-5">Waiting its turn</span>
    <Blanks op={op} />
  </div>
);

/** The free place on the rail. It opens the Pin tool. */
export const EmptyPlace = ({ open }: { open: () => void }) => (
  <button
    type="button"
    onClick={open}
    style={{ width: PAPER.width, height: PAPER.height - 38 }}
    className="paper-place"
  >
    <span aria-hidden="true" className="text-[30px] leading-8">
      +
    </span>
    Pin a task
  </button>
);
