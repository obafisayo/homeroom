"use client";

import type { Adjust, Crop } from "@/core/studio/adjust";
import { Slider } from "./controls";

export const MOST_ZOOM = 10;
export const SHAPES: { name: string; shape: [number, number] | null }[] = [
  { name: "As it is", shape: null },
  { name: "Square", shape: [1, 1] },
  { name: "Wide banner, 2 by 1", shape: [2, 1] },
  { name: "Tall story, 2 by 3", shape: [2, 3] },
];
export type Frame = { shape: number; zoom: number; across: number; down: number };
export const WHOLE: Frame = { shape: 0, zoom: 1, across: 0.5, down: 0.5 };
export const percent = (share: number) => `${Math.round(share * 100)}%`;

type Props = {
  frame: Frame;
  tone: Adjust;
  setFrame: (frame: Frame) => void;
  setTone: (tone: Adjust) => void;
};

export function PhotoControls({ frame, tone, setFrame, setTone }: Props) {
  const place = (key: "zoom" | "across" | "down", label: string, min: number, max: number, step: number) => (
    <Slider
      {...{ label, min, max, step, value: frame[key], shown: percent(frame[key]) }}
      set={(value) => setFrame({ ...frame, [key]: value })}
    />
  );
  const share = (key: "contrast" | "colour", label: string, min: number, max: number) => (
    <Slider
      {...{ label, min, max, step: 0.05, value: tone[key], shown: percent(tone[key]) }}
      set={(value) => setTone({ ...tone, [key]: value })}
    />
  );
  return (
    <>
      <label className="block">
        Shape
        <select
          className="mt-1 min-h-11 w-full rounded border border-[#7C8AA5] bg-white px-3"
          value={frame.shape}
          onChange={(event) => setFrame({ ...frame, shape: Number(event.target.value) })}
        >
          {SHAPES.map(({ name }, index) => (
            <option key={name} value={index}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-3 grid gap-1">
        {place("zoom", "Zoom", 1, MOST_ZOOM, 0.01)}
        {place("across", "Left to right", 0, 1, 0.01)}
        {place("down", "Top to bottom", 0, 1, 0.01)}
        <Slider
          {...{ label: "Brightness", min: -150, max: 150, value: Math.round(tone.brightness) }}
          set={(brightness) => setTone({ ...tone, brightness })}
        />
        {share("contrast", "Contrast", 0.5, 3)}
        {share("colour", "Color", 0, 2)}
      </div>
    </>
  );
}

const LEAST = 0.03;
/** Used while marking. Sliders do the same as drawing, for anyone who cannot drag. */
export function MarkControls({
  keep,
  setKeep,
  done,
}: {
  keep: Crop;
  setKeep: (k: Crop) => void;
  done: () => void;
}) {
  const side = (label: string, value: number, min: number, max: number, change: (value: number) => Crop) => (
    <Slider
      {...{ label, value, min, max, step: 0.01, shown: percent(value) }}
      set={(to) => setKeep(change(to))}
    />
  );
  return (
    <>
      <p>Drag a box around what must stay in the picture, such as every face. Or use these.</p>
      <div className="mt-3 grid gap-1">
        {side("Box from the left", keep.x, 0, 1 - LEAST, (x) => ({ ...keep, x, w: Math.min(keep.w, 1 - x) }))}
        {side("Box from the top", keep.y, 0, 1 - LEAST, (y) => ({ ...keep, y, h: Math.min(keep.h, 1 - y) }))}
        {side("Box width", keep.w, LEAST, 1, (w) => ({ ...keep, w: Math.min(w, 1 - keep.x) }))}
        {side("Box height", keep.h, LEAST, 1, (h) => ({ ...keep, h: Math.min(h, 1 - keep.y) }))}
      </div>
      <button type="button" className="button mt-4" onClick={done}>
        Keep this in
      </button>
    </>
  );
}

/** The box between two corners, inside the photo and never too small to see. */
export function boxBetween(a: { x: number; y: number }, b: { x: number; y: number }): Crop {
  const inside = (value: number) => Math.max(0, Math.min(1, value));
  const span = (from: number, to: number) => {
    const size = Math.max(LEAST, Math.abs(inside(to) - inside(from)));
    return { start: Math.min(1 - size, inside(Math.min(from, to))), size };
  };
  const [across, down] = [span(a.x, b.x), span(a.y, b.y)];
  return { x: across.start, y: down.start, w: across.size, h: down.size };
}
