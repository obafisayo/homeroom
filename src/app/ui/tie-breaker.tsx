import type { JobView } from "@/hub/view";
import { Fraction, RuleFraction, Sum } from "./fraction";

type Mistake = NonNullable<JobView["mistake"]>;

/** Says whether another formula fits the class too, and gives the one question that would settle it. */
export function TieBreaker({ mistake }: { mistake: Mistake }) {
  const { rival, rule, formulasTried } = mistake;
  if (!rival)
    return (
      <section aria-labelledby="tie-title" className="mt-10">
        <h2 id="tie-title" className="text-section font-bold">
          Could it be a different mistake?
        </h2>
        <p className="mt-2 max-w-[46em]">
          We tried {formulasTried} simple formulas on the answers kept from the agents. No other mistake
          passed.
        </p>
      </section>
    );
  const { tieBreaker, matched, passedMatched, wrong } = rival;
  const fits =
    matched === passedMatched
      ? "Both explain the whole quiz equally well"
      : matched > passedMatched
        ? "The other one explains the whole quiz better"
        : "The first one explains the whole quiz better";
  return (
    <section aria-labelledby="tie-title" className="mt-10">
      <h2 id="tie-title" className="text-section font-bold">
        Could it be a different mistake? Yes, one other fits
      </h2>
      <p className="mt-2 max-w-[46em]">
        A second formula would also have passed the test. {fits}: {passedMatched} and {matched} of {wrong}{" "}
        wrong answers.
      </p>
      {tieBreaker && (
        <div className="mt-4 border-y border-ink py-4">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-section">
            <strong>Ask the class this one question:</strong> <Sum {...tieBreaker.question} />
          </p>
          <ul className="mt-4 grid gap-3">
            {[rule, rival.rule].map((which, index) => (
              <li
                key={`${which.top}/${which.bottom}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-2"
              >
                <span>If they write</span>
                <Fraction {...tieBreaker.answers[index]} marked />
                <span>they are following</span>
                <RuleFraction rule={which} />
                <span>{index === 0 ? "the mistake the agent found." : "the other mistake."}</span>
              </li>
            ))}
            <li className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span>The right answer is</span>
              <Fraction {...tieBreaker.right} />
            </li>
          </ul>
          {tieBreaker.differs === "form" && (
            <p className="mt-3">
              These are the same amount written differently, so ask students not to simplify.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
