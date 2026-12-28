"use client";

import { type FormEvent, useState } from "react";
import type { Op } from "@/core/questions";
import { Sum } from "../fraction";
import { act } from "../network";
import { CLASS_TOPIC } from "../words";

const FIRST_IDEA: Record<Op, { top: string; bottom: string }> = {
  "+": { top: "a + c", bottom: "b * d" },
  "-": { top: "abs(a - c)", bottom: "max(b, d)" },
  "*": { top: "a + c", bottom: "b + d" },
};
const OPS = Object.keys(FIRST_IDEA) as Op[];
/** Teachers type the signs they know. The rule language has only * and -. */
const plain = (text: string) => text.replaceAll("\u00d7", "*").replaceAll("\u2212", "-").trim().toLowerCase();
const FIELD = "mt-1 min-h-11 w-full rounded border border-[#7C8AA5] bg-white px-3";

/** Makes a class nobody has seen. Real AI works on it, so the result is new every time. */
export function NewClassForm({ live, off }: { live: boolean; off: boolean }) {
  const [op, setOp] = useState<Op | "">("");
  const [own, setOwn] = useState(false);
  const [rule, setRule] = useState(FIRST_IDEA["+"]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const topic = own && op === "" ? "+" : op;

  const choose = (next: Op | "") => {
    setOp(next);
    setRule(FIRST_IDEA[next || "+"]);
  };
  const make = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setNote(null);
    const hidden = own ? { rule: { top: plain(rule.top), bottom: plain(rule.bottom) } } : {};
    const failed = await act("/api/classes", { op: topic || null, ...hidden });
    setBusy(false);
    setNote(
      failed
        ? { text: failed, bad: true }
        : { text: "Pinned. The agents are not told the mistake.", bad: false },
    );
  };
  const field = (part: "top" | "bottom", label: string) => (
    <label>
      {label}
      <input
        className={FIELD}
        value={rule[part]}
        onChange={(event) => setRule({ ...rule, [part]: event.target.value })}
        maxLength={60}
        required
        autoComplete="off"
      />
    </label>
  );
  return (
    <form onSubmit={make} className="mt-4 border-2 border-ink p-4">
      <h3 className="font-hand text-[21px]">Make a new class</h3>
      <p className="mt-1">30 new students with one hidden mistake. Live AI has to find it.</p>
      <label className="mt-3 block">
        Topic
        <select className={FIELD} value={topic} onChange={(event) => choose(event.target.value as Op | "")}>
          {!own && <option value="">Surprise me</option>}
          {OPS.map((each) => (
            <option key={each} value={each}>
              {CLASS_TOPIC[each]}
            </option>
          ))}
        </select>
      </label>
      <label className="mt-3 flex min-h-11 items-center gap-2">
        <input type="checkbox" className="h-5 w-5" checked={own} onChange={(e) => setOwn(e.target.checked)} />
        I will choose the mistake
      </label>
      {own && topic && (
        <div className="mt-1 grid gap-3">
          <p>
            For <Sum a={"a" as never} b={"b" as never} op={topic} c={"c" as never} d={"d" as never} /> these
            students write:
          </p>
          {field("top", "Top of their answer")}
          {field("bottom", "Bottom of their answer")}
          <p className="text-note">
            You can use lcm(b, d), gcd, max, min and abs. A mistake you choose changes nobody's trust.
          </p>
        </div>
      )}
      <button type="submit" className="button mt-3" disabled={!live || off || busy}>
        {busy ? "Making it" : "Make and pin it"}
      </button>
      {!live && (
        <p className="mt-2 text-note">
          This copy has no AI key, so it cannot work on a new class. The classes below use saved answers.
        </p>
      )}
      <div aria-live="polite">
        {note && <p className={`mt-2 ${note.bad ? "text-fail" : ""}`}>{note.text}</p>}
      </div>
    </form>
  );
}
