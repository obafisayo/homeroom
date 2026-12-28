import { seededRandom } from "../classroom";
import { MIN_WRONG_ANSWERS, PASS_MARK, type Verdict } from "../evidence";
import type { Random } from "../questions";
import type { Vars } from "../rule";

/** One quiz question in any subject. Answers are plain text, so code can compare them exactly. */
export type Item = { id: string; ask: string; right: string; at?: Vars };
export type Lesson = { topic: string; items: Item[]; rows: string[][] };
export type Predict = (item: Item) => string | null;

export const ITEMS = 12;
export const SEEN = 8;
const STUDENTS = 30;
const FOLLOWERS = 18;

/** 30 students, 18 of them with the mistake, made the same way as a maths class. */
export function makeRows(
  items: Item[],
  mistake: Predict,
  slip: (item: Item, random: Random) => string,
  seed: number,
) {
  const random = seededRandom(seed);
  const rows = Array.from({ length: STUDENTS }, (_, student) =>
    items.map((item) => {
      const follows = student < FOLLOWERS;
      if (follows && random() < 0.9) return mistake(item) ?? item.right;
      return random() < (follows ? 0.5 : 0.88) ? item.right : slip(item, random);
    }),
  );
  // Mixed, or the first 18 rows would give the followers away.
  return rows
    .map((row) => ({ row, key: random() }))
    .sort((x, y) => x.key - y.key)
    .map(({ row }) => row);
}

/** Of the wrong answers to questions `from` up to `to`, the share the rule predicts exactly. */
export function coverage({ items, rows }: Lesson, predict: Predict, from: number, to: number) {
  let wrong = 0;
  let matched = 0;
  for (let i = from; i < to; i++) {
    const predicted = predict(items[i]);
    for (const row of rows) {
      if (row[i] === items[i].right) continue;
      wrong++;
      if (row[i] === predicted) matched++;
    }
  }
  return { wrong, matched, coverage: wrong === 0 ? 0 : matched / wrong };
}

/** HUB ONLY. The same pass mark as maths, on the 4 questions the agent never saw. */
export function judgeLesson(lesson: Lesson, predict: Predict) {
  const result = coverage(lesson, predict, SEEN, ITEMS);
  const enough = result.wrong >= MIN_WRONG_ANSWERS;
  const verdict: Verdict = !enough
    ? "NOT_ENOUGH_EVIDENCE"
    : result.coverage >= PASS_MARK
      ? "PASSED"
      : "FAILED";
  return { ...result, verdict };
}

/** What an agent gets: counts of each wrong answer to questions 1 to 8. No student and no hidden question. */
export const countWrong = ({ items, rows }: Lesson) =>
  items.slice(0, SEEN).map(({ ask, right, at }, i) => {
    const counts = new Map<string, number>();
    for (const row of rows) if (row[i] !== right) counts.set(row[i], (counts.get(row[i]) ?? 0) + 1);
    const wrong = [...counts].map(([answer, students]) => ({ answer, students }));
    wrong.sort((x, y) => y.students - x.students || (x.answer < y.answer ? -1 : 1));
    return { ask, right, wrong, ...(at ? { at } : {}) };
  });
