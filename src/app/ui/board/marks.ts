import { useState } from "react";

// The teacher's own pen marks and notes. They stay in this browser: no server and no agent ever sees them.

export type Pen = "black" | "blue" | "red";
export type Point = [x: number, y: number];
export type Stroke = { id: string; pen: Pen; points: Point[] };
export type Note = { id: string; x: number; y: number; text: string };
export type Marks = { strokes: Stroke[]; notes: Note[] };

const EMPTY: Marks = { strokes: [], notes: [] };
const keyFor = (classNumber: number) => `homeroom-board-${classNumber}`;

function load(classNumber: number): Marks {
  try {
    const saved = JSON.parse(localStorage.getItem(keyFor(classNumber)) ?? "null");
    return Array.isArray(saved?.strokes) && Array.isArray(saved?.notes) ? saved : EMPTY;
  } catch {
    return EMPTY; // Storage can be blocked or damaged. The board still works, it just starts clean.
  }
}

/** One set of marks for each class, with undo. */
export function useMarks(classNumber: number) {
  const [marks, setMarks] = useState(() => load(classNumber));
  const [past, setPast] = useState<Marks[]>([]);
  const show = (next: Marks) => {
    setMarks(next);
    try {
      localStorage.setItem(keyFor(classNumber), JSON.stringify(next));
    } catch {} // Full or blocked storage loses the marks on reload, not now.
  };
  return {
    marks,
    canUndo: past.length > 0,
    /** `remember` is false while typing or dragging, so one undo does not step back a letter at a time. */
    change: (next: Marks, remember = true) => {
      if (remember) setPast([...past.slice(-49), marks]);
      show(next);
    },
    undo: () => {
      const last = past.at(-1);
      if (!last) return;
      setPast(past.slice(0, -1));
      show(last);
    },
  };
}

/** A smooth line through the points, bending at each one towards the middle of the next pair. */
export function pathOf(points: Point[]): string {
  const [[x, y], ...rest] = points;
  if (rest.length === 0) return `M${x} ${y}h0.1`; // A dot.
  const bends = rest.map(([px, py], i) => {
    const [nx, ny] = rest[i + 1] ?? [px, py];
    return `Q${px} ${py} ${(px + nx) / 2} ${(py + ny) / 2}`;
  });
  return `M${x} ${y}${bends.join("")}`;
}

/** True if the eraser touches any part of the line, including the gaps between its points. */
export function touches({ points }: Stroke, [x, y]: Point, reach: number): boolean {
  return points.some(([ax, ay], i) => {
    const [bx, by] = points[i + 1] ?? [ax, ay];
    const length = (bx - ax) ** 2 + (by - ay) ** 2;
    const along = length === 0 ? 0 : ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length;
    const t = Math.max(0, Math.min(1, along));
    return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) <= reach;
  });
}
