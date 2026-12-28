import type { ReactNode } from "react";
import type { Vars } from "@/core/rule";
import { Answer } from "./lesson-parts";

const BLUE = "#35669C";
const INK = "#14213D";
const YELLOW = "#FFE14D"; // Only for the class's mistake.

type Drawing = { width: number; height: number; draw: (value: number, fill: string) => ReactNode };
const each = (count: number, draw: (index: number) => ReactNode) =>
  Array.from({ length: Math.min(12, count) }, (_, index) => draw(index));
const block = (x: number, y: number, width: number, height: number, fill: string, key?: number) => (
  <rect key={key} x={x} y={y} width={Math.max(0, width)} height={Math.max(0, height)} fill={fill} />
);
const grey = (light: number) => {
  const value = Math.max(0, Math.min(255, Math.round(light)));
  return `rgb(${value} ${value} ${value})`;
};

/** What each topic looks like when it is done with a given answer. Topics with nothing to draw are left out. */
const DRAWINGS: Record<string, (at: Vars, highest: number) => Drawing> = {
  Margins: ({ a }) => ({
    ...{ width: a, height: a * 0.7 },
    draw: (space, fill) => block((a - space) / 2, a * 0.12, space, a * 0.46, fill),
  }),
  "Resizing a logo": ({ a, b, c }, highest) => ({
    ...{ width: c, height: Math.max(highest, 1) },
    draw: (tall, fill) => (
      <>
        {block(0, 0, c, tall, fill)}
        {/* The logo's own circle shows at once whether it was stretched. */}
        <ellipse
          cx={c / 2}
          cy={tall / 2}
          rx={(c / a) * Math.min(a, b) * 0.35}
          ry={Math.max(0, (tall / b) * Math.min(a, b) * 0.35)}
          fill="#fff"
        />
      </>
    ),
  }),
  Centering: ({ a, b }) => ({
    ...{ width: a, height: a * 0.5 },
    draw: (left, fill) => block(left, a * 0.12, b, a * 0.26, fill),
  }),
  Columns: ({ a, b, c }) => ({
    ...{ width: c, height: c * 0.45 },
    draw: (wide, fill) => each(a, (i) => block(i * (wide + b), c * 0.05, wide, c * 0.35, fill, i)),
  }),
  "Even spacing": ({ a, b, c }) => ({
    ...{ width: c, height: c * 0.3 },
    draw: (gap, fill) => each(a, (i) => block(gap + i * (b + gap), c * 0.08, b, c * 0.14, fill, i)),
  }),
  Brightness: ({ a }) => ({
    ...{ width: 120, height: 70 },
    draw: (added) => (
      <>
        {block(0, 0, 120, 42, grey(a + added + 18))}
        {block(0, 42, 120, 28, grey(a + added - 26))}
        <circle cx={78} cy={34} r={15} fill={grey(a + added + 60)} />
      </>
    ),
  }),
  "Cropping to a shape": ({ a }, highest) => ({
    ...{ width: a, height: Math.max(highest, 1) },
    draw: (tall, fill) => block(0, 0, a, tall, fill),
  }),
  "Cropping around the subject": ({ a, b, c }) => ({
    ...{ width: a, height: a * 0.4 },
    draw: (left, fill) => (
      <>
        {block(left, 0, b, a * 0.4, fill)}
        <circle cx={c} cy={a * 0.18} r={a * 0.045} fill={INK} />
      </>
    ),
  }),
};

const numberOf = (text: string) => {
  const [n, d = 1] = text.split("/").map(Number);
  return n / d;
};

export const hasPicture = (topic: string) => topic in DRAWINGS;

type Props = { topic: string; at: Vars; right: string; faulty: string };

/** The same question done the class's way and the right way, drawn to scale by code. */
export function LessonPicture({ topic, at, right, faulty }: Props) {
  const make = DRAWINGS[topic];
  if (!make) return null;
  const { width, height, draw } = make(at, Math.max(numberOf(right), numberOf(faulty)));
  const ratio = width / height;
  const one = (title: string, answer: string, fill: string) => (
    <figure>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${title}: ${answer}`}
        style={{ width: `min(100%, 340px, ${Math.round(210 * ratio)}px)` }}
        className="block border-2 border-ink bg-white"
      >
        {draw(numberOf(answer), fill)}
      </svg>
      <figcaption className="mt-2 w-fit bg-paper px-1">
        <strong>{title}:</strong> <Answer text={answer} mistake={fill === YELLOW} />
      </figcaption>
    </figure>
  );
  return (
    <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
      {one("The class's way", faulty, YELLOW)}
      {one("The right way", right, BLUE)}
    </div>
  );
}
