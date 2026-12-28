"use client";

import { type KeyboardEvent, type PointerEvent, useRef } from "react";
import type { Marks, Note } from "./marks";

const STEP = 20;
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
};
type Props = { marks: Marks; zoom: number; change: (next: Marks, remember?: boolean) => void };

function StickyNote({ note, number, marks, zoom, change }: Props & { note: Note; number: number }) {
  const grip = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const update = (changes: Partial<Note>, remember = false) =>
    change(
      { ...marks, notes: marks.notes.map((n) => (n.id === note.id ? { ...n, ...changes } : n)) },
      remember,
    );
  const place = (x: number, y: number, remember: boolean) =>
    update({ x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) }, remember);

  const down = (event: PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    grip.current = { x: event.clientX / zoom - note.x, y: event.clientY / zoom - note.y, moved: false };
  };
  const move = (event: PointerEvent) => {
    if (!grip.current) return;
    place(event.clientX / zoom - grip.current.x, event.clientY / zoom - grip.current.y, !grip.current.moved);
    grip.current.moved = true;
  };
  const drop = () => {
    grip.current = null;
  };
  const nudge = (event: KeyboardEvent) => {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    place(note.x + step[0], note.y + step[1], true);
  };
  return (
    <li
      className="absolute z-20 hidden w-56 border border-[#8FB4DE] bg-sticky md:block"
      style={{ left: note.x, top: note.y }}
    >
      <div className="flex justify-between border-b border-[#8FB4DE]">
        <button
          type="button"
          className="min-h-8 grow cursor-move touch-none px-3 text-left text-note"
          aria-label={`Move note ${number}. Use the arrow keys.`}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={drop}
          onPointerCancel={drop}
          onKeyDown={nudge}
        >
          <span aria-hidden="true">Move</span>
        </button>
        <button
          type="button"
          className="min-h-8 px-3 text-note underline underline-offset-2"
          onClick={() => change({ ...marks, notes: marks.notes.filter((n) => n.id !== note.id) })}
        >
          Remove<span className="sr-only"> note {number}</span>
        </button>
      </div>
      <textarea
        id={`note-${note.id}`}
        aria-label={`Note ${number}`}
        value={note.text}
        maxLength={280}
        rows={4}
        placeholder="Write a note"
        onChange={(event) => update({ text: event.target.value })}
        className="block w-full resize-none bg-transparent px-3 py-2 font-hand text-[19px] leading-6 text-ink placeholder:text-quiet"
      />
    </li>
  );
}

/** Notes are pale blue, because yellow on this board only ever means the class's mistake. */
export const StickyNotes = (props: Props) => (
  <ul aria-label="Your notes">
    {props.marks.notes.map((note, index) => (
      <StickyNote key={note.id} note={note} number={index + 1} {...props} />
    ))}
  </ul>
);
