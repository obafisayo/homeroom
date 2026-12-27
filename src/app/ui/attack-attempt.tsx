import type { Person, Variant } from "@/attacks/report";
import { explain, VERDICT } from "./attack-words";

function trustText({ hasAccount, before, after, quarantined }: Person): string {
  if (!hasAccount) return "has no account, so no trust to lose";
  const change = before === after ? `${after}, unchanged` : `${before} to ${after}`;
  return quarantined ? `${change}, in quarantine` : change;
}

function Trust({ people, large = false }: { people: Person[]; large?: boolean }) {
  return (
    <ul className={large ? "text-section" : ""}>
      {people.map((person) => (
        <li key={person.name}>
          <strong>{person.name}</strong>
          {person.role === "victim" ? " (the target)" : ""}: {trustText(person)}
        </li>
      ))}
    </ul>
  );
}

export const ReasonCode = ({ variant: { answer } }: { variant: Variant }) =>
  answer.codes.length > 0 && (
    <span className="text-note text-quiet">(Reason code: {answer.codes.join(", ")})</span>
  );

/** The first attempt, shown in full: what was tried, what happened, the trust and the verdict. */
export function AttackAttempt({ variant }: { variant: Variant }) {
  const { did, knew } = explain(variant);
  const { word, colour, edge } = VERDICT[variant.verdict];
  const label = "text-note text-quiet";
  return (
    <div className={`mt-4 border-l-4 pl-5 ${edge}`}>
      <p className={`text-heading font-bold ${colour}`}>
        <span className="sr-only">Verdict: </span>
        {word}
      </p>
      <dl className="mt-3 grid gap-x-10 gap-y-4 md:grid-cols-3">
        <div>
          <dt className={label}>What {variant.people[0].name} tried</dt>
          <dd>{variant.tried}.</dd>
        </div>
        <div>
          <dt className={label}>What the network did</dt>
          <dd>{did}</dd>
        </div>
        <div>
          <dt className={label}>Trust, before and after</dt>
          <dd>
            <Trust people={variant.people} large />
          </dd>
        </div>
      </dl>
      <p className="mt-4 max-w-[46em]">
        <strong>How the network knew:</strong> {knew} <ReasonCode variant={variant} />
      </p>
      {variant.note && <p className="mt-1 max-w-[46em]">{variant.note}</p>}
    </div>
  );
}

/** One line for each other attempt. It opens for more, but one that got through is always open. */
export function OtherAttempt({ variant }: { variant: Variant }) {
  const { did, knew } = explain(variant);
  const { word, colour } = VERDICT[variant.verdict];
  const more = (
    <div className="max-w-[46em] pb-4">
      <p>{variant.tried}.</p>
      <p className="mt-1">{did}</p>
      <Trust people={variant.people} />
      <p className="mt-1">
        <strong>How the network knew:</strong> {knew} <ReasonCode variant={variant} />
      </p>
      {variant.note && <p className="mt-1">{variant.note}</p>}
    </div>
  );
  const verdict = <strong className={`shrink-0 ${colour}`}>{word}</strong>;
  if (variant.verdict === "GOT THROUGH")
    return (
      <li className="border-l-4 border-t border-l-fail border-t-line pl-4 pr-2">
        <p className="flex justify-between gap-4 py-3">
          <strong>{variant.title}</strong>
          {verdict}
        </p>
        {more}
      </li>
    );
  return (
    <li className="border-t border-line">
      <details>
        <summary className="cursor-pointer py-3">
          <span className="inline-flex w-[calc(100%-1.5rem)] justify-between gap-4 align-top">
            <span className="text-action underline underline-offset-4">{variant.title}</span>
            {verdict}
          </span>
        </summary>
        {more}
      </details>
    </li>
  );
}
