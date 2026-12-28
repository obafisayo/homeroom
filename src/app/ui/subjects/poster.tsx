"use client";

import { useState } from "react";
import { LINE, type Look, linesOf, PAGE, type Words } from "@/core/studio/poster";
import { act, type Task } from "../network";

/** Draws a look exactly as the network measured it. */
function Poster({ look, words, label }: { look: Look; words: Words; label: string }) {
  return (
    <svg
      viewBox={`0 0 ${PAGE.width} ${PAGE.height}`}
      role="img"
      aria-label={label}
      className="w-full border border-line"
    >
      <rect width={PAGE.width} height={PAGE.height} fill={look.background} />
      {look.shapes.map(({ x, y, w, h, fill, oval }) =>
        oval ? (
          <ellipse
            key={`${x} ${y} ${w} ${h} ${fill}`}
            cx={x + w / 2}
            cy={y + h / 2}
            rx={w / 2}
            ry={h / 2}
            fill={fill}
          />
        ) : (
          <rect key={`${x} ${y} ${w} ${h} ${fill}`} x={x} y={y} width={w} height={h} fill={fill} />
        ),
      )}
      {look.texts.map(({ part, x, y, w, size, colour, align }) => {
        const middle = align === "center";
        return (
          <text
            key={part}
            fill={colour}
            fontSize={size}
            fontWeight={part === "title" ? 800 : 500}
            textAnchor={middle ? "middle" : "start"}
          >
            {linesOf(words[part], size, w).map((line, index) => (
              <tspan key={line} x={middle ? x + w / 2 : x} y={y + size * (0.93 + index * LINE)}>
                {line}
              </tspan>
            ))}
          </text>
        );
      })}
    </svg>
  );
}

type Result = Extract<Task["result"], { kind: "design" }>;

/** Two posters that passed, the words that tested them, and the one thing code cannot judge: taste. */
export function PosterResult({ jobId, result }: { jobId: string; result: Result }) {
  const { looks, words, longer, picked } = result;
  const [stretch, setStretch] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (looks.length === 0 || !longer) return null;
  return (
    <>
      <p className="mt-2 max-w-[46em]">
        Contrast, size, spacing and alignment were measured on both. Then longer words, which the agent never
        saw, had to fit too.
      </p>
      <label className="mt-1 flex min-h-11 w-fit items-center gap-2">
        <input
          type="checkbox"
          className="h-5 w-5"
          checked={stretch}
          onChange={(event) => setStretch(event.target.checked)}
        />
        Show the longer words
      </label>
      <ul className="mt-3 grid max-w-[760px] grid-cols-2 gap-5">
        {looks.map((look, index) => (
          <li key={look.background}>
            <Poster
              look={look}
              words={stretch ? longer : words}
              label={`Poster ${index + 1}: ${words.title}`}
            />
            <button
              type="button"
              className={`button mt-3 ${picked === index ? "" : "button-plain"}`}
              aria-pressed={picked === index}
              onClick={async () => setProblem(await act("/api/taste", { jobId, look: index }))}
            >
              {picked === index ? "Your pick" : "I prefer this one"}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 max-w-[46em]">
        {picked === null
          ? "Code cannot say which looks better, so that is up to you. Your pick changes nobody's trust."
          : "The next designer will be told what you picked. Nobody's trust changed."}
      </p>
      {problem && <p className="mt-1 text-fail">{problem}</p>}
    </>
  );
}
