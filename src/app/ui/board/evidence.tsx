"use client";

import type { State } from "../network";
import { Paper, WaitingPaper } from "./papers";
import { Rail } from "./rail";

type Props = {
  state: State;
  chosen: string | null;
  pick: (jobId: string) => void;
  viewer: string | null;
  look: (agentId: string | null) => void;
  openPin: () => void;
};

/** The rail on the Job page, where every paper is a fractions quiz. */
export const Evidence = ({ state, chosen, pick, viewer, look, openPin }: Props) => (
  <Rail
    board={state.board}
    chosen={chosen}
    working={state.running && !state.stopped ? (state.job?.workingNow?.name ?? null) : null}
    paper={(card) => (
      <Paper
        key={card.id}
        card={card}
        chosen={card.id === chosen}
        running={state.runningJob}
        pick={() => pick(card.id)}
      />
    )}
    waiting={state.queue.map(({ id, number, op }) => <WaitingPaper key={id} number={number} op={op} />)}
    {...{ viewer, look, openPin }}
  />
);
