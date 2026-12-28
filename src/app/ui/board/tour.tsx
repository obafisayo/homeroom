"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Step } from "./guides";
import { type Box, placeCard } from "./tour-place";

const SEEN = "homeroom-guide-seen";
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
export const find = (name: string | null) =>
  [...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)].find((el) => el.offsetWidth > 0) ??
  null;

type Props = {
  steps: Step[];
  close: () => void;
  /** Does the pinning for a visitor whose board is empty. Gives back a problem, if there was one. */
  pinForYou?: (() => Promise<string | null>) | null;
};

/** Points at one thing at a time. A first step without a target is a welcome, and is not counted. */
export function Tour({ steps, close, pinForYou = null }: Props) {
  const [at, setAt] = useState(0);
  const [target, setTarget] = useState<Box | null>(null);
  const [spot, setSpot] = useState<{ top: number; left: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const step = steps[at];
  const pins = step.target === "pin" ? pinForYou : null;
  const welcome = steps[0].target === null ? 1 : 0;

  // Closing puts the keyboard back where it was.
  useEffect(() => {
    const before = document.activeElement;
    return () => {
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);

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

  const next = async () => {
    if (pins) {
      const failed = await pins();
      if (failed) return setProblem(failed);
    }
    setProblem(null);
    if (at === steps.length - 1) close();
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
            {pins ? "Pin class 1 for me" : (step.next ?? (at === steps.length - 1 ? "Done" : "Next"))}
          </button>
        </div>
        {at >= welcome && (
          <p className="mt-3 text-note text-quiet">
            Step {at + 1 - welcome} of {steps.length - welcome}
          </p>
        )}
      </div>
    </>
  );
}
