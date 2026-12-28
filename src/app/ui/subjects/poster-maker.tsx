"use client";

import { useEffect, useRef, useState } from "react";
import { START_LOOKS, START_WORDS } from "@/core/studio/starts";
import { useTasks } from "../network";
import { dropDraft, readDraft } from "./drafts";
import { Maker, type Place, type Work } from "./poster-desk";

const NEW: Work = { words: START_WORDS, draft: START_LOOKS[0].look, photo: null };

/** Opens what this browser kept, or `fresh` if there is nothing. */
function Kept({ fresh, place }: { fresh: Work; place: Place }) {
  const { key, from } = place;
  const [work, setWork] = useState<{ id: number; start: Work } | null>(null);
  const first = useRef(fresh); // Polling makes a new copy each second, and must not undo anyone's work.
  useEffect(() => {
    readDraft<Work & { from: string }>(key).then((old) =>
      setWork({ id: 0, start: old?.from === from ? old : first.current }),
    );
  }, [key, from]);
  if (!work) return <p className="mt-6">Opening the poster.</p>;
  const remove = async () => {
    await dropDraft(key).catch(() => null);
    setWork({ id: work.id + 1, start: first.current });
  };
  return <Maker key={work.id} start={work.start} place={place} remove={remove} />;
}

/** Starts from an agent's poster when the address names one, and from a ready layout otherwise. */
export function PosterMaker({ job, look }: { job: string | null; look: number }) {
  const { data, error } = useTasks();
  const own = <Kept fresh={NEW} place={{ key: "poster", from: "" }} />;
  if (!job) return own;
  if (!data) return <p className="mt-6">{error ? error.message : "Opening the poster."}</p>;
  const found = data.tasks.find((task) => task.id === job)?.result;
  const draft = found?.kind === "design" ? found.looks[look] : undefined;
  if (found?.kind === "design" && draft)
    return (
      <Kept
        fresh={{ words: found.words, draft, photo: null }}
        place={{ key: "agent-poster", from: `${job}:${look}` }}
      />
    );
  return (
    <>
      <p className="mt-6">That poster is no longer here, so this is your own one.</p>
      {own}
    </>
  );
}
