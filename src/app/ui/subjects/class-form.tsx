"use client";

import { useState } from "react";
import type { FormulaSkill } from "@/core/subjects/maths";
import { act, useTasks } from "../network";

const FIELD = "mt-1 min-h-11 w-full rounded border border-[#7C8AA5] bg-white px-3";

type Props = { skill: FormulaSkill; button: string; off: boolean; made: () => void };

/** A person chooses the topic if they like, and how hard the maths is. The network chooses the mistake and the agent. */
export function ClassForm({ skill, button, off, made }: Props) {
  const { data } = useTasks();
  const [level, setLevel] = useState("");
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const topics = data?.topics.filter((each) => each.skill === skill) ?? [];
  const levels = [...new Set(topics.map((each) => each.level))];
  const chosen = levels.length === 1 ? levels[0] : level;
  const make = async () => {
    setBusy(true);
    const wanted = { level: level || null, topic: topic === "" ? null : Number(topic) };
    const failed = await act("/api/tasks", { skill, ...wanted });
    setNote({ text: failed ?? "Made. The agents are not told the mistake.", bad: failed !== null });
    setBusy(false);
    if (!failed) made();
  };
  return (
    <div className="w-full max-w-[24em]">
      {levels.length > 1 && (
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
            {levels.map((each) => (
              <option key={each} value={each}>
                {each === "JUPEB" ? "JUPEB, direct entry" : each}
              </option>
            ))}
          </select>
        </label>
      )}
      {chosen && (
        <label className="mt-3 block">
          Topic
          <select className={FIELD} value={topic} onChange={(event) => setTopic(event.target.value)}>
            <option value="">Surprise me</option>
            {topics
              .filter((each) => each.level === chosen)
              .map(({ name, index }) => (
                <option key={index} value={index}>
                  {name}
                </option>
              ))}
          </select>
        </label>
      )}
      <button type="button" className="button mt-3" disabled={off || busy} onClick={make}>
        {busy ? "Making it" : button}
      </button>
      <div aria-live="polite">
        {note && <p className={`mt-2 ${note.bad ? "text-fail" : ""}`}>{note.text}</p>}
      </div>
    </div>
  );
}
