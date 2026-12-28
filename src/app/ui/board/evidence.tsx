"use client";

import { useEffect, useRef } from "react";
import type { BoardView } from "@/hub/view-board";
import type { State } from "../network";
import { CLASS_TOPIC, LEFT_OUT } from "../words";

type Card = BoardView["cards"][number];
type Agent = BoardView["agents"][number];

// Fixed sizes, so a wire's ends can be worked out without measuring the page.
const CARD = { width: 208, gap: 24, height: 116 };
const AGENT = { width: 132, gap: 20, height: 60 };
const WIRES = 92;
const middle = (index: number, { width, gap }: { width: number; gap: number }) =>
  index * (width + gap) + width / 2;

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

/** Says why passed work earned nothing, so a full cap does not look like a stuck counter. */
function gained({ name, trust }: Card["hires"][number]): string {
  if (!trust) return "";
  const points = trust.after - trust.before;
  return `${name} ${points < 0 ? points : `+${points}`}${trust.capped ? ` (${trust.capped})` : ""}`;
}

/** Solid for an agent that was hired, in order. Dashed with a cross for one that was passed over. */
function Wires({ card, cardIndex, agents }: { card: Card; cardIndex: number; agents: Agent[] }) {
  const x1 = middle(cardIndex, CARD);
  const at = (name: string) =>
    middle(
      agents.findIndex((agent) => agent.name === name),
      AGENT,
    );
  const hired = new Set(card.hires.map((hire) => hire.name));
  const curve = (x2: number) => `M${x1} 0C${x1} ${WIRES * 0.6} ${x2} ${WIRES * 0.4} ${x2} ${WIRES}`;
  return (
    <>
      {card.passedOver
        .filter(({ displayName }) => !hired.has(displayName))
        .map(({ displayName }) => {
          const x2 = at(displayName);
          return (
            <g key={displayName} stroke="#7C8AA5" fill="none">
              <path d={curve(x2)} strokeWidth="2" strokeDasharray="5 6" />
              <path d={`M${x2 - 6} ${WIRES - 24}l12 12m0 -12l-12 12`} strokeWidth="3" />
            </g>
          );
        })}
      {card.hires.map(({ contractId, name, status }, index) => {
        const x2 = at(name);
        const working = status === "OFFERED" || status === "ACCEPTED";
        const colour = working
          ? "#1F4FBF"
          : status === "FAILED" || status === "EXPIRED"
            ? "#B3261E"
            : "#14213D";
        return (
          <g key={contractId}>
            <path d={curve(x2)} stroke={colour} strokeWidth={working ? 4 : 2.5} fill="none" />
            <circle cx={x2} cy={WIRES - 18} r="11" fill={colour} />
            <text x={x2} y={WIRES - 13} textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700">
              {index + 1}
            </text>
          </g>
        );
      })}
    </>
  );
}

function TaskCard({
  card,
  chosen,
  running,
  pick,
}: {
  card: Card;
  chosen: boolean;
  running: string | null;
  pick: () => void;
}) {
  const { text, colour } = statusOf(card, running);
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={pick}
      style={{ width: CARD.width, height: CARD.height }}
      className={`relative shrink-0 bg-white px-4 pb-3 pt-5 text-left ${chosen ? "border-[3px] border-ink" : "border border-[#7C8AA5] hover:bg-[#F0F4FA]"}`}
    >
      <span
        aria-hidden="true"
        className="absolute left-1/2 top-[-7px] h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-ink"
      />
      <strong className="block">
        Class {card.classNumber}
        {card.edited > 0 && ", edited"}
      </strong>
      <span className="block text-note">{CLASS_TOPIC[card.op]}</span>
      <strong className={`block ${colour}`}>{text}</strong>
    </button>
  );
}

function Agents({ agents, working }: { agents: Agent[]; working: string | null }) {
  return (
    <ul className="flex" style={{ gap: AGENT.gap }} aria-label="Agents on the network">
      {agents.map(({ id, name, trust, status }) => (
        <li
          key={id}
          style={{ width: AGENT.width, height: AGENT.height }}
          className={`shrink-0 rounded-full border-2 px-3 py-1.5 text-center leading-5 ${name === working ? "border-action bg-[#DBE5F8]" : status === "active" ? "border-ink bg-white" : "border-dashed border-[#7C8AA5] bg-paper text-quiet"}`}
        >
          <strong className="block">{name}</strong>
          <span className="text-note">
            {status === "active"
              ? `Trust ${trust}`
              : status === "paused"
                ? `Paused, ${trust}`
                : `Quarantine, ${trust}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

type Props = { state: State; chosen: string | null; pick: (jobId: string) => void };

/** The pinned tasks, the agents, and the wires the network drew between them. The teacher cannot draw one. */
export function Evidence({ state, chosen, pick }: Props) {
  const { cards, agents } = state.board;
  const index = cards.findIndex((card) => card.id === chosen);
  const card = cards[index];
  const places = cards.length + state.queue.length;
  const width = Math.max(places * (CARD.width + CARD.gap), agents.length * (AGENT.width + AGENT.gap));
  const scroller = useRef<HTMLDivElement>(null);
  // Keeps the chosen card in sight without moving the page up or down.
  useEffect(() => {
    const left = middle(index, CARD) - (scroller.current?.clientWidth ?? 0) / 2;
    scroller.current?.scrollTo({ left });
  }, [index]);
  const working = state.running && !state.stopped ? (state.job?.workingNow?.name ?? null) : null;
  return (
    <section aria-label="Tasks and agents">
      <div ref={scroller} className="overflow-x-auto pb-2 pt-2">
        <div style={{ width }}>
          <div className="flex" style={{ gap: CARD.gap, minHeight: CARD.height }}>
            {cards.map((each) => (
              <TaskCard
                key={each.id}
                card={each}
                chosen={each.id === chosen}
                running={state.runningJob}
                pick={() => pick(each.id)}
              />
            ))}
            {state.queue.map(({ id, number, op }) => (
              <div
                key={id}
                style={{ width: CARD.width, height: CARD.height }}
                className="shrink-0 border border-dashed border-[#7C8AA5] px-4 pb-3 pt-5 text-quiet"
              >
                <strong className="block">Class {number}</strong>
                <span className="block text-note">{CLASS_TOPIC[op]}</span>
                Waiting its turn
              </div>
            ))}
          </div>
          <svg aria-hidden="true" width={width} height={WIRES} className="block">
            {card && <Wires card={card} cardIndex={index} agents={agents} />}
          </svg>
          <Agents agents={agents} working={working} />
        </div>
      </div>
      {card?.hires.some((hire) => hire.trust) && (
        <p className="mt-2 text-note">
          <strong>Trust from this task:</strong>{" "}
          {card.hires
            .filter((hire) => hire.trust)
            .map(gained)
            .join(". ")}
          .
        </p>
      )}
      {card && card.passedOver.length > 0 && (
        <p className="mt-2 text-note">
          <strong>Passed over by the network:</strong>{" "}
          {card.passedOver
            .map(({ displayName, reasonCode }) => `${displayName}, ${LEFT_OUT[reasonCode] ?? reasonCode}`)
            .join(". ")}
          .
        </p>
      )}
    </section>
  );
}

/** What the hub answered to each stress test. Red means it was refused. */
export function Stamps({ stamps }: { stamps: State["stamps"] }) {
  if (stamps.length === 0) return null;
  const colour = (stamp: string) =>
    stamp === "BLOCKED" || stamp === "DENIED" || stamp === "GOT THROUGH"
      ? "border-fail text-fail"
      : "border-ink text-ink";
  return (
    <section aria-label="Stress tests" className="mt-6">
      <ul className="flex flex-wrap gap-4" aria-live="polite">
        {stamps.map(({ id, title, stamp, code, reason }) => (
          <li key={id} className="w-[300px] border border-dashed border-[#7C8AA5] bg-white p-4 text-note">
            <p className="font-bold">{title}</p>
            <p
              className={`my-3 w-fit -rotate-3 border-[3px] px-3 py-0.5 text-section font-bold ${colour(stamp)}`}
            >
              {stamp}
            </p>
            <p>
              {reason} {code && <span className="text-quiet">(Reason code: {code})</span>}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
