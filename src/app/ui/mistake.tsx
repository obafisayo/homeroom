import type { JobView } from "@/hub/view";
import { Fraction, RuleFraction, Sum, WithFractions } from "./fraction";
import { plainFormula } from "./words";

type Props = {
  mistake: NonNullable<JobView["mistake"]>;
  finder: string;
  studentTotal: number;
  drawIt: boolean;
  ask: () => void;
};

/** The answer to "What mistake is the class making?", and the proof that it is right. */
export function Mistake({ mistake, finder, studentTotal, drawIt, ask }: Props) {
  const { example, rule, explanation, studentCount, test } = mistake;
  const { working } = example;
  return (
    <>
      <h1 className="font-hand text-[34px] leading-10">
        {studentCount} of {studentTotal} students share one mistake
      </h1>
      {working && <p className="mt-4">This is how they work it out:</p>}
      {working && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-3 text-[27px] leading-none md:gap-x-4 md:text-example">
          <Sum {...example.question} />
          <span>=</span>
          <mark className={`${drawIt ? "drawn " : ""}px-1 py-1 md:px-2 text-[0.75em]`}>
            <Fraction n={plainFormula(working.top)} d={plainFormula(working.bottom)} />
          </mark>
          <span>=</span>
          <mark className={`${drawIt ? "drawn " : ""}px-1 py-1 md:px-2`}>
            <Fraction n={working.answer.n} d={working.answer.d} />
          </mark>
        </p>
      )}
      <p className="mt-4">
        The right answer is <Fraction n={example.right.n} d={example.right.d} />
      </p>

      {test && (
        <p className="mt-6 max-w-[34em] border-l-4 border-pass pl-4 text-section">
          <strong className="text-pass">Passed.</strong> Tested on answers {finder} never saw: this rule
          predicted{" "}
          <strong>
            {test.matched} of {test.wrong}
          </strong>{" "}
          wrong answers.
        </p>
      )}

      <div className="mt-6 flex max-w-[42em] flex-wrap items-center gap-x-4 gap-y-2">
        <span>The rule they follow, for</span>
        <Sum a={"a" as never} b={"b" as never} op={example.question.op} c={"c" as never} d={"d" as never} />
        <span>is</span>
        <RuleFraction rule={rule} />
      </div>
      <p className="mt-3 max-w-[42em] text-quiet">
        {finder} explains: <WithFractions text={explanation} />{" "}
        <button type="button" className="link" onClick={ask}>
          Ask {finder} about this
        </button>
      </p>
    </>
  );
}
