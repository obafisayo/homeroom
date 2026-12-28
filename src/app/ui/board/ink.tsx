"use client";

import { type PointerEvent, useRef, useState } from "react";
import { type Marks, type Pen, type Point, pathOf, touches } from "./marks";
import type { Tool } from "./tray";

export const INK: Record<Pen, string> = { black: "#14213D", blue: "#1F4FBF", red: "#B3261E" };
const ERASER_REACH = 14;

type Props = {
  tool: Tool;
  zoom: number;
  marks: Marks;
  change: (next: Marks, remember?: boolean) => void;
};

/** The clear sheet over the board that holds pen marks. It only catches the pointer while a pen or the eraser is held. */
export function Ink({ tool, zoom, marks, change }: Props) {
  const [line, setLine] = useState<Point[]>([]);
  const erasing = useRef<{ changed: boolean } | null>(null);
  const pen = tool === "select" || tool === "eraser" ? null : tool;

  const at = (event: PointerEvent<SVGSVGElement>): Point => {
    const box = event.currentTarget.getBoundingClientRect();
    return [Math.round((event.clientX - box.left) / zoom), Math.round((event.clientY - box.top) / zoom)];
  };
  const erase = (point: Point) => {
    if (!erasing.current) return;
    const strokes = marks.strokes.filter((stroke) => !touches(stroke, point, ERASER_REACH));
    if (strokes.length === marks.strokes.length) return;
    change({ ...marks, strokes }, !erasing.current.changed); // One undo brings back the whole wipe.
    erasing.current.changed = true;
  };
  const down = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pen) return setLine([at(event)]);
    erasing.current = { changed: false };
    erase(at(event));
  };
  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (erasing.current) return erase(at(event));
    if (line.length === 0) return;
    const next = at(event);
    const last = line[line.length - 1];
    if (Math.hypot(next[0] - last[0], next[1] - last[1]) >= 3) setLine([...line, next]);
  };
  const up = () => {
    erasing.current = null;
    if (pen && line.length > 0)
      change({ ...marks, strokes: [...marks.strokes, { id: crypto.randomUUID(), pen, points: line }] });
    setLine([]);
  };
  return (
    <svg
      aria-hidden="true"
      className={`absolute inset-0 z-10 hidden h-full w-full md:block ${tool === "select" ? "pointer-events-none" : "touch-none cursor-crosshair"}`}
      fill="none"
      strokeWidth={4}
      strokeLinecap="round"
      strokeLinejoin="round"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {marks.strokes.map((stroke) => (
        <path key={stroke.id} d={pathOf(stroke.points)} stroke={INK[stroke.pen]} />
      ))}
      {pen && line.length > 0 && <path d={pathOf(line)} stroke={INK[pen]} />}
    </svg>
  );
}
