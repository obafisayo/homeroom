import type { JobView } from "@/hub/view";
import { RuleFraction, Sum } from "./fraction";

type Props = { truth: NonNullable<JobView["truth"]>; finder: string | null };

/** The mistake hidden in a new class, shown once the finding is settled. */
export function Truth({ truth: { rule, op, by, same }, finder }: Props) {
  const verdict = same
    ? { word: "Exactly right.", colour: "text-pass", edge: "border-pass" }
    : finder
      ? { word: "Not the same rule.", colour: "text-fail", edge: "border-fail" }
      : { word: "Not found.", colour: "text-fail", edge: "border-fail" };
  const said = same
    ? `${finder} found the hidden mistake.`
    : finder
      ? `${finder}'s rule fits most answers, but it is not the one that made them.`
      : "No agent found the hidden mistake.";
  return (
    <section
      aria-label="The hidden mistake"
      className={`appear mt-6 max-w-[42em] border-l-4 pl-4 ${verdict.edge}`}
    >
      <p>
        <strong className={verdict.colour}>{verdict.word}</strong> {said}
      </p>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span>{by === "teacher" ? "You hid" : "The network hid"} this: for</span>
        <Sum a={"a" as never} b={"b" as never} op={op} c={"c" as never} d={"d" as never} />
        <span>they write</span>
        <RuleFraction rule={rule} />
      </p>
      <p className="mt-2 text-note text-quiet">No agent was told this, before or after the job.</p>
    </section>
  );
}
