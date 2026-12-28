import type { JobView } from "@/hub/view";
import { Fraction } from "./fraction";

type Mistake = NonNullable<JobView["mistake"]>;

/** The wrong answers the rule does not predict, so the headline number hides nothing. */
export function Leftovers({ mistake }: { mistake: Mistake }) {
  const { leftovers, rival } = mistake;
  if (leftovers.length === 0) return null;
  const slips = leftovers.filter((item) => item.kind === "slip").length;
  const unexplained = leftovers.length - slips;
  return (
    <section aria-labelledby="left-title" className="mb-10">
      <h2 id="left-title" className="font-hand text-[25px] leading-8">
        {leftovers.length} wrong answers this mistake does not explain
      </h2>
      <p className="mt-2 max-w-[46em]">
        {slips} look like slips: the bottom is right and the top is 1 to 3 out.{" "}
        {unexplained === 0
          ? "None is left over, so there is no sign of a second shared mistake."
          : `${unexplained} fit neither. ${
              rival && rival.explainsLeftovers > 0
                ? `The other mistake above explains ${rival.explainsLeftovers} of them.`
                : "They could be a second mistake."
            }`}
      </p>
      <details className="mt-2">
        <summary className="link min-h-11 py-2">See all {leftovers.length}</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full max-w-[720px] border-collapse text-left">
            <thead>
              <tr className="border-b border-ink">
                {["Student", "Question", "Wrote", "Right answer", "Looks like"].map((title) => (
                  <th key={title} scope="col" className="py-2 pr-4">
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {leftovers.map((item) => (
                <tr key={`${item.student} ${item.question}`} className="border-b border-line">
                  <td className="py-2 pr-4 whitespace-nowrap">{item.student}</td>
                  <td className="pr-4">
                    {item.question}
                    {item.hidden && <span className="text-note text-quiet"> (kept from agents)</span>}
                  </td>
                  <td className="pr-4">
                    <Fraction {...item.given} />
                  </td>
                  <td className="pr-4">
                    <Fraction {...item.right} />
                  </td>
                  <td>{item.kind === "slip" ? "A slip" : "Unexplained"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
