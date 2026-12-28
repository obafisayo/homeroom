import type { State } from "../network";

/** What the hub answered to each stress test. Red means it was refused, or that it should have been. */
export function Stamps({ stamps }: { stamps: State["stamps"] }) {
  if (stamps.length === 0) return null;
  const colour = (stamp: string) =>
    stamp === "BLOCKED" || stamp === "DENIED" || stamp === "GOT THROUGH" ? "text-fail" : "text-ink";
  return (
    <section aria-label="Stress tests" className="mt-8">
      <ul className="flex flex-wrap gap-6" aria-live="polite">
        {stamps.map(({ id, title, stamp, code, reason }) => (
          <li key={id} className="slip w-[290px] p-4 text-note">
            <p className="font-bold">{title}</p>
            <p className={`stamp ${colour(stamp)}`}>{stamp}</p>
            <p>
              {reason} {code && <span className="text-quiet">(Reason code: {code})</span>}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
