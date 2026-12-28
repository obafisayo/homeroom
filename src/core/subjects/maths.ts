import { z } from "zod";
import { seededRandom } from "../classroom";
import { lowestTerms } from "../fraction";
import { evaluateFormula, type Rule, type Vars } from "../rule";
import { ruleSchema } from "../schemas";
import { ITEMS, type Item, type Lesson, makeRows } from "./lesson";
import { type FormulaTopic, MATHS_TOPICS } from "./maths-topics";
import { DESIGN_TOPICS, PHOTO_TOPICS } from "./studio-topics";

export const mathsSchema = z.strictObject({ rule: ruleSchema, explanation: z.string().min(1).max(600) });

/** The answer as text in lowest terms, such as "7", "-3" or "-3/4". Null if there is no such number. */
export function mathsAnswer(rule: Rule, at: Vars): string | null {
  try {
    const [top, bottom] = [evaluateFormula(rule.top, at), evaluateFormula(rule.bottom, at)];
    if (bottom === 0) return null;
    const { n, d } = lowestTerms(bottom < 0 ? { n: 0 - top, d: -bottom } : { n: top, d: bottom });
    return d === 1 ? `${n}` : `${n}/${d}`;
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

export const predictMaths = (rule: Rule) => (item: Item) => (item.at ? mathsAnswer(rule, item.at) : null);

/** The kinds of class whose mistake is a formula in the numbers of the question. */
export const FORMULA_TOPICS = { maths: MATHS_TOPICS, design_class: DESIGN_TOPICS, photo_class: PHOTO_TOPICS };
export type FormulaSkill = keyof typeof FORMULA_TOPICS;
export const FORMULA_SKILLS = ["maths", "design_class", "photo_class"] as const satisfies FormulaSkill[];

/** One number says both the topic and the class, so a job needs nothing else to rebuild it. */
const STEP = 10_000;
export const mathsSeed = (topic: number, seed: number) => topic * STEP + seed;

/** The topics of one level, with the place of each in the full list. */
export const topicsFor = (skill: FormulaSkill, level: string | null) =>
  FORMULA_TOPICS[skill].flatMap(({ level: its, name }, index) =>
    level === null || its === level ? [{ skill, level: its, index, name }] : [],
  );

const NEEDED = ITEMS + 4;

/** Questions where the right way and every mistake all give different answers. */
function tellingItems(topic: FormulaTopic, random: () => number): Item[] {
  const items: Item[] = [];
  const used = new Set<string>();
  for (let tries = 0; items.length < NEEDED && tries < 5000; tries++) {
    const pick = (range: [number, number] = [0, 0]) =>
      range[0] + Math.floor(random() * (range[1] - range[0] + 1));
    const { a, b, c, d } = topic.numbers;
    const at = { a: pick(a), b: pick(b), c: pick(c), d: pick(d) };
    const ask = topic.ask.replace(/\{([abcd])\}/g, (_, letter: keyof Vars) => `${at[letter]}`);
    if (used.has(ask) || topic.fits?.(at) === false) continue;
    const answers = [topic.right, ...topic.mistakes].map((rule) => mathsAnswer(rule, at));
    if (answers.includes(null) || new Set(answers).size < answers.length) continue;
    used.add(ask);
    items.push({ id: `q${items.length + 1}`, ask, right: answers[0] as string, at });
  }
  return items;
}

/** The class. `mistake` is HUB ONLY. */
export function mathsLesson(
  seed: number,
  skill: FormulaSkill = "maths",
): Lesson & { about: FormulaTopic; mistake: Rule; spare: Item[] } {
  const topics: FormulaTopic[] = FORMULA_TOPICS[skill];
  const about = topics[Math.floor(seed / STEP) % topics.length];
  const random = seededRandom(seed);
  const mistake = about.mistakes[Math.floor(random() * about.mistakes.length)];
  const items = tellingItems(about, random);
  const slip = ({ right }: Item, next: () => number) => {
    const [n, d] = right.split("/");
    return `${Number(n) + 1 + Math.floor(next() * 3)}${d ? `/${d}` : ""}`;
  };
  const quiz = items.slice(0, ITEMS);
  const rows = makeRows(quiz, predictMaths(mistake), slip, seed + 1);
  return { topic: about.name, items: quiz, rows, about, mistake, spare: items.slice(ITEMS) };
}
