"use client";

import { useEffect, useRef } from "react";
import type { BoardView } from "@/hub/view-board";
import type { State } from "../network";
import { LEFT_OUT } from "../words";
import { Magnets } from "./magnets";
import { EmptyPlace, Paper, WaitingPaper } from "./papers";
import { Felt, MAGNET, middle, PAPER, WIRES, Wires } from "./wires";

type Card = BoardView["cards"][number];

/** Says why passed work earned nothing, so a full cap does not look like a stuck counter. */
function gained({ name, trust }: Card["hires"][number]): string {
  if (!trust) return "";
  const points = trust.after - trust.before;
  return `${name} ${points < 0 ? points : `+${points}`}${trust.capped ? ` (${trust.capped})` : ""}`;
}

type Props = {
  state: State;
  chosen: string | null;
  pick: (jobId: string) => void;
  viewer: string | null;
  look: (agentId: string | null) => void;
  openPin: () => void;
};

/** Quizzes on the rail, agents as magnets, and the lines the network drew between them. */
export function Evidence({ state, chosen, pick, viewer, look, openPin }: Props) {
  const { cards, agents } = state.board;
  const index = cards.findIndex((card) => card.id === chosen);
  const card = cards[index];
  const places = cards.length + state.queue.length + 1;
  const width = Math.max(places * (PAPER.width + PAPER.gap), agents.length * (MAGNET.width + MAGNET.gap));
  const scroller = useRef<HTMLDivElement>(null);
  // Keeps the chosen quiz in sight without moving the page up or down.
  useEffect(() => {
    const left = middle(index, PAPER) - (scroller.current?.clientWidth ?? 0) / 2;
    scroller.current?.scrollTo({ left });
  }, [index]);
  const working = state.running && !state.stopped ? (state.job?.workingNow?.name ?? null) : null;
  return (
    <section aria-label="Tasks and agents" data-tour="rail" className="relative -mx-4 md:-mx-8">
      <div aria-hidden="true" className="rail" />
      <div ref={scroller} className="relative overflow-x-auto scroll-smooth px-4 pb-3 pt-[7px] md:px-8">
        <div style={{ width }}>
          <div className="flex" style={{ gap: PAPER.gap, height: PAPER.height }}>
            {cards.map((each) => (
              <Paper
                key={each.id}
                card={each}
                chosen={each.id === chosen}
                running={state.runningJob}
                pick={() => pick(each.id)}
              />
            ))}
            {state.queue.map(({ id, number, op }) => (
              <WaitingPaper key={id} number={number} op={op} />
            ))}
            <EmptyPlace open={openPin} />
          </div>
          <svg aria-hidden="true" width={width} height={WIRES} className="block overflow-visible">
            <Felt />
            {card && <Wires card={card} cardIndex={index} agents={agents} />}
          </svg>
          <Magnets agents={agents} working={working} viewer={viewer} look={card ? look : null} />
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
