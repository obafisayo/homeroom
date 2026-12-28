import { z } from "zod";
import { seededRandom } from "../classroom";
import { lowestTerms } from "../fraction";
import { shuffle } from "../questions";
import { evaluateFormula, type Rule } from "../rule";
import { ruleSchema } from "../schemas";
import { ITEMS, type Item, type Lesson, makeRows } from "./lesson";

/** Two measurements, a and b, and the formula that joins them. */
type Topic = {
  name: string;
  a: string;
  b: string;
  wanted: string;
  right: Rule;
  mistakes: Rule[];
  ask: string;
  /** For the teacher, once the mistake is found. */
  method: string;
};

const over = (top: string, bottom = "1"): Rule => ({ top, bottom });
export const SCIENCE_TOPICS: Topic[] = [
  {
    ...{ name: "speed", a: "distance in miles", b: "time in hours", wanted: "speed in miles per hour" },
    ...{ right: over("a", "b"), mistakes: [over("b", "a"), over("a * b"), over("a - b"), over("a + b")] },
    ask: "A bike goes {a} miles in {b} hours. What is its speed, in miles per hour?",
    method: "Divide the distance by the time. \u201cMiles per hour\u201d means miles for each one hour.",
  },
  {
    ...{ name: "density", a: "mass in grams", b: "volume in cubic centimeters", wanted: "density" },
    ...{
      right: over("a", "b"),
      mistakes: [over("b", "a"), over("a * b"), over("a - b"), over("a", "2 * b")],
    },
    ask: "A block has a mass of {a} grams and a volume of {b} cubic centimeters. What is its density?",
    method: "Divide the mass by the volume, to get the mass in each cubic centimeter.",
  },
  {
    ...{ name: "force", a: "mass in kilograms", b: "acceleration", wanted: "force in newtons" },
    ...{ right: over("a * b"), mistakes: [over("a", "b"), over("a + b"), over("a - b"), over("b", "a")] },
    ask: "A cart of {a} kilograms speeds up at {b} meters per second squared. What is the force, in newtons?",
    method: "Multiply the mass by the acceleration. More of either one needs more force.",
  },
];

/** Only a and b exist here. */
export const scienceRuleSchema = ruleSchema.refine(
  ({ top, bottom }) => !/\b[cd]\b/.test(`${top} ${bottom}`),
  "Use only a and b",
);
export const scienceSchema = z.strictObject({
  rule: scienceRuleSchema,
  explanation: z.string().min(1).max(600),
});

/** The answer as text in lowest terms: "3" or "3/4". Null if the rule gives no usable number. */
export function scienceAnswer(rule: Rule, a: number, b: number): string | null {
  try {
    const at = { a, b, c: 0, d: 0 };
    const [n, bottom] = [evaluateFormula(rule.top, at), evaluateFormula(rule.bottom, at)];
    if (n < 0 || bottom <= 0) return null;
    const { n: top, d } = lowestTerms({ n, d: bottom });
    return d === 1 ? `${top}` : `${top}/${d}`;
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

const numbersIn = (item: Item) => (item.ask.match(/\d+/g) ?? []).map(Number);
export const predictScience = (rule: Rule) => (item: Item) => {
  const [a, b] = numbersIn(item);
  return scienceAnswer(rule, a, b);
};

/** The class. `mistake` is HUB ONLY. */
export function scienceLesson(seed: number): Lesson & { about: Topic; mistake: Rule; spare: Item[] } {
  const random = seededRandom(seed);
  const about = SCIENCE_TOPICS[Math.floor(random() * SCIENCE_TOPICS.length)];
  const mistake = about.mistakes[Math.floor(random() * about.mistakes.length)];
  const pairs: [number, number][] = [];
  for (let b = 2; b <= 12; b++) for (let a = b + 1; a <= 48; a++) pairs.push([a, b]);
  // Only numbers where every mistake, and the right way, give different answers.
  const telling = pairs.filter(([a, b]) => {
    const all = [about.right, ...about.mistakes].map((rule) => scienceAnswer(rule, a, b));
    return !all.includes(null) && new Set(all).size === all.length;
  });
  const items = shuffle(telling, random)
    .slice(0, ITEMS + 4)
    .map(([a, b], i) => ({
      id: `q${i + 1}`,
      ask: about.ask.replace("{a}", `${a}`).replace("{b}", `${b}`),
      right: scienceAnswer(about.right, a, b) ?? "",
    }));
  const used = items.slice(0, ITEMS);
  const slip = ({ right }: Item, next: () => number) => {
    const [n, d] = right.split("/");
    return `${Number(n) + 1 + Math.floor(next() * 3)}${d ? `/${d}` : ""}`;
  };
  const rows = makeRows(used, predictScience(mistake), slip, seed + 1);
  return { topic: about.name, items: used, rows, about, mistake, spare: items.slice(ITEMS) };
}
