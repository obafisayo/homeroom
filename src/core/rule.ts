import { type Fraction, gcd, lcm } from "./fraction";
import type { Question } from "./questions";

/** A mistake written as two formulas over a, b, c and d. */
export type Rule = { top: string; bottom: string };

export type Vars = { a: number; b: number; c: number; d: number };

const FUNCTIONS: Record<string, { args: number; run: (...n: number[]) => number }> = {
  max: { args: 2, run: Math.max },
  min: { args: 2, run: Math.min },
  lcm: { args: 2, run: lcm },
  gcd: { args: 2, run: gcd },
  abs: { args: 1, run: Math.abs },
};

/** Works out a formula such as "a + max(b, d)". Throws on anything outside the small grammar. */
export function evaluateFormula(source: string, vars: Vars): number {
  if (source.length > 60) throw new Error("Formula is too long");
  const tokens = source.match(/\d+|[a-z]+|[-+*(),]/g) ?? [];
  if (tokens.join("") !== source.replace(/\s/g, ""))
    throw new Error("Formula has a character that is not allowed");
  let at = 0;

  const expect = (token: string) => {
    if (tokens[at++] !== token) throw new Error(`Expected ${token}`);
  };
  const sum = (): number => {
    let left = product();
    while (tokens[at] === "+" || tokens[at] === "-") {
      const op = tokens[at++];
      const right = product();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };
  const product = (): number => {
    let left = value();
    while (tokens[at] === "*") {
      at++;
      left *= value();
    }
    return left;
  };
  const value = (): number => {
    const token = tokens[at++];
    if (token === undefined) throw new Error("Formula ended early");
    if (/^\d+$/.test(token)) return Number(token);
    if (token === "(") {
      const inside = sum();
      expect(")");
      return inside;
    }
    if (Object.hasOwn(FUNCTIONS, token)) {
      const fn = FUNCTIONS[token];
      expect("(");
      const args = [sum()];
      while (tokens[at] === ",") {
        at++;
        args.push(sum());
      }
      expect(")");
      if (args.length !== fn.args) throw new Error(`${token} needs ${fn.args} value(s)`);
      return fn.run(...args);
    }
    if (Object.hasOwn(vars, token)) return vars[token as keyof Vars];
    throw new Error(`Unknown name: ${token}`);
  };

  const result = sum();
  if (at !== tokens.length) throw new Error("Unexpected extra text");
  if (!Number.isSafeInteger(result)) throw new RangeError("Result is too large");
  return result;
}

/** True if the text is inside the grammar. Check this before trusting a rule from an agent. */
export function isFormula(source: string): boolean {
  try {
    evaluateFormula(source, { a: 1, b: 2, c: 1, d: 3 });
    return true;
  } catch {
    return false;
  }
}

/** The answer a student following this rule would give, or null if it gives no usable fraction. */
export function applyRule(rule: Rule, { a, b, c, d }: Question): Fraction | null {
  try {
    const n = evaluateFormula(rule.top, { a, b, c, d });
    const bottom = evaluateFormula(rule.bottom, { a, b, c, d });
    return bottom > 0 ? { n, d: bottom } : null;
  } catch (error) {
    // Too large for this question means "no match". Bad grammar is a bug in the caller.
    if (error instanceof RangeError) return null;
    throw error;
  }
}

/** A faulty answer worked through with real numbers, such as top "1 + 1", bottom "2 + 3", answer 2/5. */
export type Working = { top: string; bottom: string; answer: Fraction };

/** Shows how a student following the rule gets their answer. Code writes this, so it is always true. */
export function showWorking(rule: Rule, question: Question): Working | null {
  const answer = applyRule(rule, question);
  if (!answer) return null;
  const fill = (formula: string) =>
    formula.replace(/\b[abcd]\b/g, (letter) => String(question[letter as keyof Vars]));
  return { top: fill(rule.top), bottom: fill(rule.bottom), answer };
}

/** The working on one line: "(1 + 1) / (2 + 3) = 2/5". */
export const workingAsText = ({ top, bottom, answer }: Working): string =>
  `(${top}) / (${bottom}) = ${answer.n}/${answer.d}`;
