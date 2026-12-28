import type { DataShown, Variant } from "@/attacks/report";
import { ReasonCode } from "./attack-attempt";
import { explain, VERDICT } from "./attack-words";
import { Fraction, Sum } from "./fraction";

export function Rows({ questions, rows }: Pick<DataShown, "questions" | "rows">) {
  const label = "sticky left-0 bg-white pr-3 text-left font-normal whitespace-nowrap";
  return (
    <section
      className="relative mt-3 max-h-[430px] overflow-auto border-y border-ink"
      aria-label="Student rows"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling area must be reachable by keyboard
      tabIndex={0}
    >
      <table className="w-full min-w-[560px] text-center text-note">
        <thead>
          <tr className="border-b border-ink">
            <th scope="col" className={label}>
              Student
            </th>
            {questions.map((q, index) => (
              <th key={q.id} scope="col" className="px-1 py-1">
                Q{index + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows?.map((row) => (
            <tr key={row.label} className="border-b border-line">
              <th scope="row" className={label}>
                {row.label}
              </th>
              {questions.map((q) => (
                <td key={q.id} className="px-1 py-1">
                  <Fraction {...row.answers[q.id]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function Totals({ questions, totals }: Pick<DataShown, "questions" | "totals">) {
  return (
    <table className="mt-3 w-full border-y border-ink text-note">
      <thead>
        <tr className="border-b border-ink text-left">
          <th className="py-1">Question</th>
          <th className="text-right">Right</th>
          <th className="text-right">Wrong</th>
        </tr>
      </thead>
      <tbody>
        {totals?.map(({ questionId, right, wrong }, index) => (
          <tr key={questionId} className="border-b border-line">
            <th scope="row" className="py-1 text-left font-normal">
              <span className="mr-3 inline-block w-6 align-middle font-bold">Q{index + 1}</span>
              <Sum {...questions[index]} />
            </th>
            <td className="text-right">{right}</td>
            <td className="text-right">{wrong}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Shown({ data }: { data: DataShown | null }) {
  if (!data) return <p className="mt-3">Nothing at all.</p>;
  return data.rows ? <Rows {...data} /> : <Totals {...data} />;
}
const amount = (data: DataShown | null) =>
  !data ? "No data" : data.rows ? `${data.rows.length} student rows, names hidden` : "Class totals only";

/** What losing trust means: the same agent, on the same job, sees less about the students. */
export function DataShrinks({ variant }: { variant: Variant }) {
  if (!variant.data) return null;
  const { before, after } = variant.data;
  const [agent] = variant.people;
  const { did, knew } = explain(variant);
  const { word, colour } = VERDICT[variant.verdict];
  return (
    <section aria-labelledby="shrinks" className="mt-10">
      <h3 id="shrinks" className="text-section font-bold">
        Less trust means less student data
      </h3>
      <p className="mt-1 max-w-[46em]">
        <strong className={colour}>{word}.</strong> {variant.tried}. The network{" "}
        {did[0].toLowerCase() + did.slice(1)}
      </p>
      <p className="mt-1 max-w-[46em]">
        <strong>How the network knew:</strong> {knew} <ReasonCode variant={variant} />
      </p>
      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_170px_330px]">
        <div className="min-w-0">
          <h4 className="font-bold">Before: {amount(before)}</h4>
          <Shown data={before} />
          {before?.rows && (
            <p className="mt-2 text-note">Scroll inside the table to see all {before.rows.length}.</p>
          )}
        </div>
        <div className="self-center border-y-2 border-ink py-4 lg:text-center">
          <p>{agent.name}'s trust</p>
          <p className="text-heading font-bold">
            {agent.before} to {agent.after}
          </p>
          <p className="text-note">The other job it was already doing now shows it less.</p>
        </div>
        <div>
          <h4 className="font-bold">After: {amount(after)}</h4>
          <Shown data={after} />
        </div>
      </div>
    </section>
  );
}
