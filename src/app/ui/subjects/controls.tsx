"use client";

import type { ReactNode } from "react";

type SliderProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  shown?: string;
  set: (value: number) => void;
};

export function Slider({ label, value, min, max, step = 1, shown, set }: SliderProps) {
  return (
    <label className="block">
      <span className="flex justify-between gap-4">
        {label} <span>{shown ?? value}</span>
      </span>
      <input
        type="range"
        className="h-8 w-full accent-[#1F4FBF]"
        {...{ min, max, step, value }}
        aria-valuetext={shown}
        onChange={(event) => set(Number(event.target.value))}
      />
    </label>
  );
}

export const ColourField = ({
  label,
  value,
  set,
}: {
  label: string;
  value: string;
  set: (hex: string) => void;
}) => (
  <label className="flex min-h-11 items-center justify-between gap-4">
    {label}
    <input
      type="color"
      className="h-9 w-16 cursor-pointer rounded border border-[#7C8AA5] bg-white p-1"
      value={value.toLowerCase()}
      onChange={(event) => set(event.target.value.toUpperCase())}
    />
  </label>
);

/** The same measurements an agent's work gets, shown while a person works. They never block a download. */
export function Checks({ problems, good }: { problems: ReactNode[]; good: string }) {
  return (
    <div aria-live="polite" className="mt-4 border-t border-line pt-3">
      <h2 className="font-bold">What the network would say</h2>
      {problems.length === 0 ? (
        <p className="mt-1">
          <strong className="text-pass">Passes.</strong> {good}
        </p>
      ) : (
        <ul className="mt-1 list-disc pl-5">
          {problems.map((problem, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the list is made again each time
            <li key={index}>{problem}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Saves a canvas as a file on this device. */
export function saveCanvas(canvas: HTMLCanvasElement, name: string, type: "image/png" | "image/jpeg") {
  return new Promise<boolean>((done) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return done(false);
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        done(true);
      },
      type,
      0.92,
    );
  });
}
