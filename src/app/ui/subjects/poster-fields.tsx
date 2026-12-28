"use client";

import { type Look, PAGE, type Part, type Words } from "@/core/studio/poster";
import { ColourField, Slider } from "./controls";
import type { Piece, PosterPhoto } from "./poster-art";

export const PART_NAMES: Record<Part, string> = {
  title: "Title",
  when: "When",
  where: "Where",
  call: "Last line",
};
const FIELD = "mt-1 min-h-11 w-full rounded border border-[#7C8AA5] bg-white px-3";

export type AnyBox = Partial<Look["texts"][number] & Look["shapes"][number]>;
type Props = {
  look: Look;
  words: Words;
  photo: PosterPhoto | null;
  chosen: Piece;
  setChosen: (piece: Piece) => void;
  setWords: (words: Words) => void;
  change: (changes: AnyBox) => void;
};

/** Everything about the chosen piece, so nothing needs a mouse. */
export function PosterFields({ look, words, photo, chosen, setChosen, setWords, change }: Props) {
  const text = chosen.kind === "text" ? look.texts[chosen.index] : undefined;
  const shape = chosen.kind === "shape" ? look.shapes[chosen.index] : undefined;
  const box = text ?? shape ?? (chosen.kind === "photo" ? photo : null);
  /** The words have a height of their own. A shape or a photo has the one it is given. */
  const tall = text ? null : box;
  return (
    <>
      <label className="mt-4 block font-bold">
        Change
        <select
          className={`${FIELD} font-normal`}
          value={`${chosen.kind} ${chosen.index}`}
          onChange={(event) => {
            const [kind, index] = event.target.value.split(" ");
            setChosen({ kind: kind as Piece["kind"], index: Number(index) });
          }}
        >
          {look.texts.map(({ part }, index) => (
            <option key={part} value={`text ${index}`}>
              {PART_NAMES[part]}
            </option>
          ))}
          {photo && <option value="photo 0">Photo</option>}
          {look.shapes.map(({ oval }, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a shape is known only by its place
            <option key={index} value={`shape ${index}`}>
              Shape {index + 1}, {oval ? "oval" : "rectangle"}
            </option>
          ))}
        </select>
      </label>
      {text && (
        <label className="mt-3 block">
          Words
          <input
            className={FIELD}
            maxLength={60}
            value={words[text.part]}
            onChange={(event) => setWords({ ...words, [text.part]: event.target.value })}
          />
        </label>
      )}
      {box && (
        <div className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {text && (
            <Slider label="Size" min={14} max={140} value={text.size} set={(size) => change({ size })} />
          )}
          {text && (
            <ColourField label="Text color" value={text.colour} set={(colour) => change({ colour })} />
          )}
          {shape && <ColourField label="Fill color" value={shape.fill} set={(fill) => change({ fill })} />}
          <Slider label="Width" min={20} max={PAGE.width - box.x} value={box.w} set={(w) => change({ w })} />
          {tall && (
            <Slider
              label="Height"
              min={10}
              max={PAGE.height - tall.y}
              value={tall.h}
              set={(h) => change({ h })}
            />
          )}
          <Slider label="Across" min={0} max={PAGE.width - box.w} value={box.x} set={(x) => change({ x })} />
          <Slider
            label="Down"
            min={0}
            max={Math.max(0, PAGE.height - box.h)}
            value={box.y}
            set={(y) => change({ y })}
          />
        </div>
      )}
    </>
  );
}
