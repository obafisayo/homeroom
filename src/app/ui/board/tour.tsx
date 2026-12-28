"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { act, type State } from "../network";
import { type Box, placeCard } from "./tour-place";

const SEEN = "homeroom-guide-seen";
type Step = { target: string | null; title: string; text: string; next: string };

const STEPS: Step[] = [
  {
    target: null,
    title: "Welcome to Homeroom",
    text: "AI agents find the mistake a class shares, and have to prove it. This guide takes about a minute. You can leave it at any point.",
    next: "Show me round",
  },
  {
    target: "pin",
    title: "You pin the task",
    text: "Pick a class quiz and it goes up on the board. That is your part. You never choose the agent.",
    next: "Pin class 1 for me",
  },
  {
    target: "rail",
    title: "The network chooses the agents",
    text: "Each line shows who was hired, in order. The number on a magnet is its trust. Only work that passes our checks raises it.",
    next: "Next",
  },
  {
    target: "lens",
    title: "See what an agent sees",
    text: "Choose an agent here, or press its magnet. Tape covers everything it is never sent.",
    next: "Next",
  },
  {
    target: "stress",
    title: "Try to break it",
    text: "Forge a message or let in an agent that guesses. Each stamp is the network's real answer.",
    next: "Next",
  },
  {
    target: "stop",
    title: "You can always stop it",
    text: "One press stops every agent, even in the middle of its work. Nothing reaches students until you approve it.",
    next: "Start using the board",
  },
];

/** Opens by itself on the first visit only. */
export function useTour() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      if (!localStorage.getItem(SEEN)) setOpen(true);
    } catch {
      // Storage is blocked, so we cannot tell. The guide stays on the tray.
    }
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    try {
      localStorage.setItem(SEEN, "yes");
    } catch {}
  }, []);
  return { open, show: useCallback(() => setOpen(true), []), close };
}

/** The same thing can be on the page twice, once for phones. This finds the one that shows. */
const find = (name: string | null) =>
  [...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)].find((el) => el.offsetWidth > 0) ??
  null;

export function Tour({ state, close }: { state: State; close: () => void }) {
  const [at, setAt] = useState(0);
  const [target, setTarget] = useState<Box | null>(null);
  const [spot, setSpot] = useState<{ top: number; left: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const step = STEPS[at];

  useEffect(() => {
    find(step.target)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [step.target]);
  // The card is hidden until it has a place, and a hidden heading cannot take focus.
  const placed = spot !== null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: move the keyboard here at every step
  useEffect(() => {
    if (placed) title.current?.focus({ preventScroll: true });
  }, [placed, at]);

  // The board can move while an agent works, so the light follows its target.
  useLayoutEffect(() => {
    let frame = 0;
    let last = "";
    const follow = () => {
      const box = find(step.target)?.getBoundingClientRect();
      const size = card.current?.getBoundingClientRect();
      const now = [
        box?.top,
        box?.left,
        box?.width,
        box?.height,
        size?.height,
        innerWidth,
        innerHeight,
      ].join();
      if (now !== last && size) {
        last = now;
        const found = box ? { top: box.top, left: box.left, width: box.width, height: box.height } : null;
        setTarget(found);
        setSpot(placeCard(found, size, { width: innerWidth, height: innerHeight }));
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [step.target]);

  useEffect(() => {
    const leave = (event: KeyboardEvent) => event.key === "Escape" && close();
    addEventListener("keydown", leave);
    return () => removeEventListener("keydown", leave);
  }, [close]);

  const hasTask = state.board.cards.length + state.queue.length > 0;
  const pinsForYou = step.target === "pin" && !hasTask && !state.stopped;
  const next = async () => {
    if (pinsForYou) {
      const failed = await act("/api/jobs", { classNumbers: [1] });
      if (failed) return setProblem(failed);
    }
    setProblem(null);
    if (at === STEPS.length - 1) close();
    else setAt(at + 1);
  };
  const PAD = 6;
  return (
    <>
      <div
        aria-hidden="true"
        className="tour-light"
        style={
          target
            ? {
                top: target.top - PAD,
                left: target.left - PAD,
                width: target.width + PAD * 2,
                height: target.height + PAD * 2,
              }
            : { top: "50%", left: "50%", width: 0, height: 0 }
        }
      />
      <div
        ref={card}
        role="dialog"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        className="tour-card"
        style={spot ?? { visibility: "hidden" }}
      >
        <div key={at} className="appear">
          <h2
            id="tour-title"
            ref={title}
            tabIndex={-1}
            className="font-hand text-[26px] leading-8 outline-none"
          >
            {step.title}
          </h2>
          <p id="tour-text" className="mt-2">
            {step.text}
          </p>
          {problem && (
            <p role="alert" className="mt-2 text-fail">
              {problem}
            </p>
          )}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button type="button" className="link min-h-11" onClick={close}>
            {at === 0 ? "Skip the guide" : "Skip the rest"}
          </button>
          <button type="button" className="button" onClick={next}>
            {step.target === "pin" && !pinsForYou ? "Next" : step.next}
          </button>
        </div>
        {at > 0 && (
          <p className="mt-3 text-note text-quiet">
            Step {at} of {STEPS.length - 1}
          </p>
        )}
      </div>
    </>
  );
}
