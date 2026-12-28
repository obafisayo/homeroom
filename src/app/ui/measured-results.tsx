import type { Measured } from "@/server/results";
import { Fraction } from "./fraction";
import { plainFormula } from "./words";

const Formula = ({ top, bottom }: { top: string; bottom: string }) => (
  <Fraction n={plainFormula(top)} d={plainFormula(bottom)} />
);
const day = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" });

/** The repeated runs, good and bad. Every number is counted from the results folder. */
export function MeasuredResults({ results: r }: { results: Measured }) {
  return (
    <section aria-labelledby="measured" className="mt-14 border-t border-ink pt-6">
      <h2 id="measured" className="font-hand text-[25px] leading-8">
        Measured results
      </h2>
      <p className="max-w-[46em]">
        One run proves little, so we repeated the work on classes that were never used while building. Model:{" "}
        {r.model}. Measured on {day(r.started)}.
      </p>
      <dl data-tour="measured" className="mt-5 grid gap-x-12 gap-y-6 md:grid-cols-3">
        <div>
          <dt>Found exactly the right rule</dt>
          <dd className="text-example font-bold">
            {r.trulyRight} of {r.classes}
          </dd>
          <dd>
            {r.passedTest} of {r.classes} passed the hidden test. That includes {r.nearMisses.length} near
            miss
            {r.nearMisses.length === 1 ? "" : "es"} that got through. In {r.noAnswer}, it gave no answer.
          </dd>
        </div>
        <div>
          <dt>Wrong stories caught</dt>
          <dd className="text-example font-bold">
            {r.caught} of {r.attacks}
          </dd>
          <dd>Each story described a different operation from its sum. {r.gotThrough} got through.</dd>
        </div>
        <div>
          <dt>Honest stories wrongly flagged</dt>
          <dd className="text-example font-bold">
            {r.flagged} of {r.stories}
          </dd>
          <dd>These were written by the AI Writer doing its best.</dd>
        </div>
      </dl>
      {r.nearMisses.map(({ seed, rule, real, hidden }) => (
        <p key={seed} className="mt-6 border-l-4 border-fail pl-4">
          <strong className="text-fail">Got through.</strong> In class {seed} the real rule was{" "}
          <Formula {...real} />, but the network accepted <Formula {...rule} />. The two often give the same
          answer, and it predicted {hidden.matched} of {hidden.wrong} hidden wrong answers.
        </p>
      ))}
      <h3 className="mt-6 font-bold">Limits</h3>
      <ul className="mt-1 max-w-[46em] list-disc pl-5">
        {r.limits.map((limit) => (
          <li key={limit}>{limit}</li>
        ))}
      </ul>
    </section>
  );
}
