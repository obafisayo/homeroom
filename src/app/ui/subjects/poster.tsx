"use client";

import Link from "next/link";
import { useState } from "react";
import { act, type Task } from "../network";
import { PosterArt } from "./poster-art";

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
            <PosterArt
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
            <Link className="link mt-2 block w-fit py-1" href={`/subjects/poster?job=${jobId}&look=${index}`}>
              Edit this poster
            </Link>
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
