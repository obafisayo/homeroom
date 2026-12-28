import type { ReactNode } from "react";
import type { Question } from "@/core/questions";
import type { Rule, Working } from "@/core/rule";
import { plainFormula, SIGN, SPOKEN_SIGN } from "./words";

type Part = string | number;

/** Every fraction in the app: one number above a line and one below, read aloud as "1 over 2". */
export function Fraction({ n, d, marked = false }: { n: Part; d: Part; marked?: boolean }) {
  const body = (
    <span className="inline-flex flex-col items-stretch text-center align-middle leading-[1.15]">
      <span className="sr-only">
        {n} over {d}
      </span>
      <span aria-hidden="true" className="px-[0.2em]">
        {n}
      </span>
      <span aria-hidden="true" className="border-t-[max(1px,0.06em)] border-current px-[0.2em]">
        {d}
      </span>
    </span>
  );
  return marked ? <mark className="inline-block px-[0.15em] py-[0.1em] align-middle">{body}</mark> : body;
}

/** A sum such as 1/4 + 1/9. */
export function Sum({ a, b, op, c, d }: Omit<Question, "id">) {
  return (
    <span className="inline-flex items-center gap-[0.3em]">
      <Fraction n={a} d={b} />
      <span aria-hidden="true">{SIGN[op]}</span>
      <span className="sr-only">{SPOKEN_SIGN[op]}</span>
      <Fraction n={c} d={d} />
    </span>
  );
}

/** Marked in yellow only when it is the class's mistake. */
export const RuleFraction = ({ rule, marked = true }: { rule: Rule; marked?: boolean }) => (
  <Fraction n={plainFormula(rule.top)} d={plainFormula(rule.bottom)} marked={marked} />
);

/** How a student with the mistake gets their answer. */
export const WorkingOut = ({ working }: { working: Working }) => (
  <span className="inline-flex flex-wrap items-center gap-[0.35em]">
    <Fraction n={plainFormula(working.top)} d={plainFormula(working.bottom)} marked />
    <span>=</span>
    <Fraction n={working.answer.n} d={working.answer.d} marked />
  </span>
);

/** Text written by others, with any "1/2" in it shown as a stacked fraction. */
export function WithFractions({ text }: { text: string }): ReactNode {
  return text.split(/(\d+\s*\/\s*\d+)/).map((part, index) => {
    const [, n, d] = part.match(/^(\d+)\s*\/\s*(\d+)$/) ?? [];
    // biome-ignore lint/suspicious/noArrayIndexKey: the text never changes order
    return n ? <Fraction key={index} n={n} d={d} /> : part;
  });
}
