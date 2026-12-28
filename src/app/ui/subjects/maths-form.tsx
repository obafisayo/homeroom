"use client";

import Link from "next/link";
import { useState } from "react";
import { act, useTasks } from "../network";

const FIELD = "mt-1 min-h-11 w-full rounded border border-[#7C8AA5] bg-white px-3";

/** A person chooses how hard, and the topic if they like. The network chooses the mistake and the agent. */
export function MathsForm({ off, linked = false }: { off: boolean; linked?: boolean }) {
  const { data } = useTasks();
  const [level, setLevel] = useState("");
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const topics = data?.topics ?? [];
  const make = async () => {
    setBusy(true);
    const wanted = { level: level || null, topic: topic === "" ? null : Number(topic) };
    const failed = await act("/api/tasks", { skill: "maths", ...wanted });
    setNote({ text: failed ?? "Made. The agents are not told the mistake.", bad: failed !== null });
    setBusy(false);
  };
  return (
    <div className="w-full max-w-[24em]">
      <label className="block">
        Level
        <select
          className={FIELD}
          value={level}
          onChange={(event) => {
            setLevel(event.target.value);
            setTopic("");
          }}
        >
          <option value="">Any level</option>
          {[...new Set(topics.map((each) => each.level))].map((each) => (
            <option key={each} value={each}>
              {each === "JUPEB" ? "JUPEB, direct entry" : each}
            </option>
          ))}
        </select>
      </label>
      {level && (
        <label className="mt-3 block">
          Topic
          <select className={FIELD} value={topic} onChange={(event) => setTopic(event.target.value)}>
            <option value="">Surprise me</option>
            {topics
              .filter((each) => each.level === level)
              .map(({ name, index }) => (
                <option key={index} value={index}>
                  {name}
                </option>
              ))}
          </select>
        </label>
      )}
      <button type="button" className="button mt-3" disabled={off || busy} onClick={make}>
        {busy ? "Making it" : "Make a maths class"}
      </button>
      <div aria-live="polite">
        {note && (
          <p className={`mt-2 ${note.bad ? "text-fail" : ""}`}>
            {note.text}{" "}
            {linked && !note.bad && (
              <Link className="link" href="/subjects">
                Watch it on Subjects
              </Link>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
