import { type Fraction, gcd, lowestTerms, sameValue } from "./fraction";
import { applyRule, type Rule } from "./rule";

export type Op = "+" | "-" | "*";
export type Question = {
  id: string;
  a: number;
  b: number;
  op: Op;
  c: number;
  d: number;
};

/** Returns a number from 0 up to 1. Passed in, so the same seed always gives the same class. */
export type Random = () => number;

/** TEST DATA ONLY. Agents must never see this table. */
export const TABLE_RULES = {
  addBoth: { op: "+", top: "a + c", bottom: "b + d" },
  biggerBottom: { op: "+", top: "a + c", bottom: "max(b, d)" },
  lcdOnly: { op: "+", top: "a + c", bottom: "lcm(b, d)" },
  subBoth: { op: "-", top: "abs(a - c)", bottom: "abs(b - d)" },
  crossMultiply: { op: "*", top: "a * d", bottom: "b * c" },
} as const satisfies Record<string, Rule & { op: Op }>;

export type RuleName = keyof typeof TABLE_RULES;
export const RULE_NAMES = Object.keys(TABLE_RULES) as RuleName[];

export function rightAnswer({ a, b, op, c, d }: Question): Fraction {
  if (op === "*") return lowestTerms({ n: a * c, d: b * d });
  const second = op === "+" ? c * b : -c * b;
  return lowestTerms({ n: a * d + second, d: b * d });
}

/** Same sum, counting 1/2 + 1/3 and 1/3 + 1/2 as one. Order matters only for subtraction. */
export function sameSum(x: Question, y: Question): boolean {
  if (x.op !== y.op) return false;
  const same = x.a === y.a && x.b === y.b && x.c === y.c && x.d === y.d;
  const swapped = x.a === y.c && x.b === y.d && x.c === y.a && x.d === y.b;
  return same || (x.op !== "-" && swapped);
}

/** True if the question separates the right answer and every table rule for its operation. */
export function tellsRulesApart(question: Question): boolean {
  const seen = [rightAnswer(question)];
  if (seen[0].n <= 0) return false;
  for (const name of RULE_NAMES) {
    if (TABLE_RULES[name].op !== question.op) continue;
    const faulty = applyRule(TABLE_RULES[name], question);
    if (!faulty || faulty.n === 0) return false;
    if (seen.some((answer) => sameValue(answer, faulty))) return false;
    seen.push(faulty);
  }
  return true;
}

export function shuffle<T>(items: T[], random: Random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const PROPER_FRACTIONS: Fraction[] = [];
for (let d = 2; d <= 12; d++) {
  for (let n = 1; n < d; n++) if (gcd(n, d) === 1) PROPER_FRACTIONS.push({ n, d });
}

// The list never changes for an operation, so it is worked out once.
const usableByOp = new Map<Op, Question[]>();

/** Every question the generator can make for an operation. */
export function usableQuestions(op: Op): Question[] {
  const known = usableByOp.get(op);
  if (known) return known;
  const all = PROPER_FRACTIONS.flatMap((x) =>
    PROPER_FRACTIONS.filter((y) => x.d !== y.d).map((y) => ({ id: "", a: x.n, b: x.d, op, c: y.n, d: y.d })),
  ).filter(tellsRulesApart);
  usableByOp.set(op, all);
  return all;
}

/** Shuffles every usable question and takes the first few. It cannot loop forever. */
export function generateQuestions(op: Op, count: number, random: Random): Question[] {
  const picked: Question[] = [];
  for (const question of shuffle(usableQuestions(op), random)) {
    if (picked.length === count) break;
    if (picked.some((other) => sameSum(other, question))) continue;
    picked.push({ ...question, id: `q${picked.length + 1}` });
  }
  return picked;
}
