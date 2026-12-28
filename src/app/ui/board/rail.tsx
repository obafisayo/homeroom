"use client";

import { type ReactNode, useEffect, useRef } from "react";
import type { BoardView } from "@/hub/view-board";
import { LEFT_OUT } from "../words";
import { Magnets } from "./magnets";
import { EmptyPlace } from "./papers";
import { Felt, MAGNET, middle, PAPER, WIRES, Wires } from "./wires";

type Card = BoardView["cards"][number];

/** Says why passed work earned nothing, so a full cap does not look like a stuck counter. */
function gained({ name, trust }: Card["hires"][number]): string {
  if (!trust) return "";
  const points = trust.after - trust.before;
  return `${name} ${points < 0 ? points : `+${points}`}${trust.capped ? ` (${trust.capped})` : ""}`;
}

type Props = {
  board: BoardView;
  chosen: string | null;
  /** The name of the agent at work now. */
  working: string | null;
  paper: (card: Card) => ReactNode;
  waiting: ReactNode[];
  viewer?: string | null;
  look?: (agentId: string | null) => void;
  openPin: () => void;
  /** Shown in place of the magnets while nobody has joined. */
  nobody?: string;
};

/** Papers on the rail, agents as magnets, and the lines the network drew between them. */
export function Rail(props: Props) {
  const { board, chosen, working, paper, waiting, viewer = null, look, openPin, nobody } = props;
  const { cards, agents } = board;
  const index = cards.findIndex((card) => card.id === chosen);
  const card = cards[index];
  const places = cards.length + waiting.length + 1;
  const width = Math.max(places * (PAPER.width + PAPER.gap), agents.length * (MAGNET.width + MAGNET.gap));
  const scroller = useRef<HTMLDivElement>(null);
  // Keeps the chosen paper in sight without moving the page up or down.
  useEffect(() => {
    const left = middle(index, PAPER) - (scroller.current?.clientWidth ?? 0) / 2;
    scroller.current?.scrollTo({ left });
  }, [index]);
  return (
    <section aria-label="Tasks and agents" data-tour="rail" className="relative -mx-4 md:-mx-8">
      <div aria-hidden="true" className="rail" />
      <div ref={scroller} className="relative overflow-x-auto scroll-smooth px-4 pb-3 pt-[7px] md:px-8">
        <div style={{ width }}>
          <div className="flex" style={{ gap: PAPER.gap, height: PAPER.height }}>
            {cards.map(paper)}
            {waiting}
            <EmptyPlace open={openPin} />
          </div>
          {agents.length === 0 ? (
            <p className="mt-5 max-w-[min(34em,80vw)]">{nobody}</p>
          ) : (
            <>
              {/* With nothing pinned there are no lines to draw, so the magnets move up. */}
              <svg
                aria-hidden="true"
                width={width}
                height={card ? WIRES : 28}
                className="block overflow-visible"
              >
                <Felt />
                {card && <Wires card={card} cardIndex={index} agents={agents} />}
              </svg>
              <Magnets agents={agents} working={working} viewer={viewer} look={card && look ? look : null} />
            </>
          )}
        </div>
      </div>
      <div className="px-4 text-note md:px-8">
        {card?.hires.some((hire) => hire.trust) && (
          <p className="mt-1">
            <strong>Trust from this task:</strong>{" "}
            {card.hires
              .filter((hire) => hire.trust)
              .map(gained)
              .join(". ")}
            .
          </p>
        )}
        {card && card.passedOver.length > 0 && (
          <p className="mt-1">
            <strong>Passed over by the network:</strong>{" "}
            {card.passedOver
              .map(({ displayName, reasonCode }) => `${displayName}, ${LEFT_OUT[reasonCode] ?? reasonCode}`)
              .join(". ")}
            .
          </p>
        )}
      </div>
    </section>
  );
}
