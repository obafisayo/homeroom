import type { JobView } from "@/hub/view";
import { Fraction, RuleFraction, Sum } from "./fraction";

type Mistake = NonNullable<JobView["mistake"]>;

/** Says whether another formula fits the class too, and gives the one question that would settle it. */
export function TieBreaker({ mistake }: { mistake: Mistake }) {
  const { rival, rule, formulasTried } = mistake;
  if (!rival)
    return (
      <section aria-labelledby="tie-title" className="mb-10">
        <h2 id="tie-title" className="font-hand text-[25px] leading-8">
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
      ? `Over the whole quiz, each explains ${matched} of ${wrong} wrong answers, so these answers cannot settle it.`
      : `Over the whole quiz, the mistake the agent found explains ${passedMatched} of ${wrong} wrong answers. The other explains ${matched}${matched > passedMatched ? ", so it is the better fit" : ""}.`;
  return (
    <section aria-labelledby="tie-title" className="mb-10">
      <h2 id="tie-title" className="font-hand text-[25px] leading-8">
        Could it be a different mistake? Yes, one other fits
      </h2>
      <p className="mt-2 max-w-[46em]">A second formula would also have passed the test. {fits}</p>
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
                <Fraction {...tieBreaker.answers[index]} marked={index === 0} />
                <span>they are following</span>
                <RuleFraction rule={which} marked={index === 0} />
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
