import type { PointerEvent, Ref } from "react";
import { type Box, LINE, type Look, linesOf, PAGE, type Words } from "@/core/studio/poster";

/** Something on the poster that can be picked up: a text by its place in the list, or a shape. */
export type Piece = { kind: "text" | "shape" | "photo"; index: number };
/** A person's own photo, held in the page as text so that it can be saved with the drawing. */
export type PosterPhoto = Box & { src: string };
type Props = {
  look: Look;
  words: Words;
  label: string;
  ref?: Ref<SVGSVGElement>;
  photo?: PosterPhoto | null;
  chosen?: Piece | null;
  grab?: (piece: Piece, event: PointerEvent<SVGElement>) => void;
};

/** Draws a look exactly as it is measured. */
export function PosterArt({ look, words, label, ref, photo, chosen, grab }: Props) {
  const pick = (kind: Piece["kind"], index: number) =>
    grab && {
      onPointerDown: (event: PointerEvent<SVGElement>) => grab({ kind, index }, event),
      style: { cursor: "move", touchAction: "none" },
    };
  const box =
    chosen?.kind === "photo"
      ? photo
      : chosen && (chosen.kind === "text" ? look.texts : look.shapes)[chosen.index];
  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${PAGE.width} ${PAGE.height}`}
      role="img"
      aria-label={label}
      fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      className="w-full select-none border border-line"
    >
      <rect width={PAGE.width} height={PAGE.height} fill={look.background} />
      {photo && (
        <image
          href={photo.src}
          {...{ x: photo.x, y: photo.y, width: photo.w, height: photo.h }}
          preserveAspectRatio="xMidYMid slice"
          {...pick("photo", 0)}
        />
      )}
      {look.shapes.map(({ x, y, w, h, fill, oval }, index) => {
        const key = `shape ${index}`;
        const drag = pick("shape", index);
        return oval ? (
          <ellipse key={key} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} fill={fill} {...drag} />
        ) : (
          <rect key={key} x={x} y={y} width={w} height={h} fill={fill} {...drag} />
        );
      })}
      {look.texts.map(({ part, x, y, w, h, size, colour, align }, index) => {
        const middle = align === "center";
        return (
          <g key={part} {...pick("text", index)}>
            {grab && <rect x={x} y={y} width={w} height={h} fill="transparent" />}
            <text
              fill={colour}
              fontSize={size}
              fontWeight={part === "title" ? 800 : 500}
              textAnchor={middle ? "middle" : "start"}
            >
              {linesOf(words[part], size, w).map((line, row) => (
                <tspan
                  // biome-ignore lint/suspicious/noArrayIndexKey: two lines can hold the same words
                  key={row}
                  x={middle ? x + w / 2 : x}
                  y={y + size * (0.93 + row * LINE)}
                >
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        );
      })}
      {box && (
        <rect
          data-guide=""
          {...{ x: box.x, y: box.y, width: box.w, height: box.h }}
          fill="none"
          stroke="#1F4FBF"
          strokeWidth="3"
          strokeDasharray="9 6"
          pointerEvents="none"
        />
      )}
    </svg>
  );
}
