import type { Rule } from "@/core/rule";
import { Fraction, RuleFraction } from "../fraction";
import { plainFormula } from "../words";

/** Yellow is only for the class's mistake. */
export function Answer({ text, mistake = false }: { text: string; mistake?: boolean }) {
  const [n, d] = text.split("/");
  if (d) return <Fraction n={n} d={d} marked={mistake} />;
  return mistake ? <mark className="px-[0.2em]">{text}</mark> : <span>{text}</span>;
}

export const Formula = ({ rule, marked = false }: { rule: Rule; marked?: boolean }) => {
  if (rule.bottom !== "1") return <RuleFraction rule={rule} marked={marked} />;
  const text = plainFormula(rule.top);
  return marked ? <mark className="px-[0.2em]">{text}</mark> : <span>{text}</span>;
};
