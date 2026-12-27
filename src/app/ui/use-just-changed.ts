"use client";

import { useEffect, useState } from "react";

const PLAY_MS = 900;

/**
 * True for a moment after a value changes while the page is open. It is never true for the first value seen,
 * so opening or refreshing the page shows the final state at once.
 */
export function useJustChanged(thing: string, value: string): boolean {
  const [seen, setSeen] = useState({ thing, value });
  const [playing, setPlaying] = useState(false);
  if (seen.thing !== thing || seen.value !== value) {
    setSeen({ thing, value });
    setPlaying(seen.thing === thing);
  }
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setPlaying(false), PLAY_MS);
    return () => clearTimeout(timer);
  }, [playing]);
  return playing;
}
