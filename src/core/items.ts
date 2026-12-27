import { type Fraction, sameValue } from "./fraction";
import { type Op, type Question, rightAnswer, sameSum } from "./questions";
import { applyRule, type Rule } from "./rule";

/** n/d is the option shown. why = feedback for a student who picks it. */
export type Option = Fraction & { why: string };
export type PracticeQuestion = Question & {
  story: string;
  options: Option[];
  answerIndex: number;
};

export type ItemReason =
  | "WRONG_COUNT"
  | "WRONG_OPERATION"
  | "BAD_FRACTION"
  | "WRONG_ANSWER"
  | "ANSWER_MATCHES_RULE"
  | "RULE_NOT_TRAPPED"
  | "DUPLICATE_OPTIONS"
  | "STORY_MISSING_NUMBERS"
  | "REPEATED_QUESTION";

export type Problem = { code: ItemReason; questionId: string | null };

export const PRACTICE_COUNT = 6;
const MAX_BOTTOM = 100;

/** Turns ¼ into 1/4, so every story writes fractions the same way. */
export function plainStory(story: string): string {
  // NFKC turns ¼ into 1⁄4 with a special slash.
  return story.normalize("NFKC").replaceAll("\u2044", "/").trim();
}

/** Fractions written in a story. A mixed number like "2 1/4" stays whole. */
function fractionsInStory(story: string): string[] {
  const plain = plainStory(story);
  return [...plain.matchAll(/(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)/g)].map(([, whole, n, d]) =>
    whole ? `${whole} ${n}/${d}` : `${n}/${d}`,
  );
}

function storyHasExactlyTheseFractions({ story, a, b, c, d }: PracticeQuestion): boolean {
  const first = `${a}/${b}`;
  const second = `${c}/${d}`;
  const found = fractionsInStory(story);
  // Repeating a fraction is fine, but 1/4 + 1/4 must mention it twice.
  const enough = first !== second || found.length >= 2;
  const noExtras = found.every((f) => f === first || f === second);
  return found.includes(first) && found.includes(second) && enough && noExtras;
}

function checkOne(item: PracticeQuestion, rule: Rule, op: Op): ItemReason[] {
  // The rule only describes a mistake in the class's own operation, so stop here.
  if (item.op !== op) return ["WRONG_OPERATION"];
  const bottoms = [item.b, item.d, ...item.options.map((option) => option.d)];
  // The other checks mean nothing with a broken fraction, so stop here.
  if (bottoms.some((bottom) => bottom < 1 || bottom > MAX_BOTTOM)) return ["BAD_FRACTION"];

  const found: ItemReason[] = [];
  const right = rightAnswer(item);
  const faulty = applyRule(rule, item);
  const marked = item.options[item.answerIndex];

  if (!marked || !sameValue(marked, right)) found.push("WRONG_ANSWER");
  if (faulty && sameValue(faulty, right)) found.push("ANSWER_MATCHES_RULE");
  else if (!faulty || !item.options.some((option) => sameValue(option, faulty))) {
    found.push("RULE_NOT_TRAPPED");
  }
  if (item.options.some((x, i) => item.options.slice(i + 1).some((y) => sameValue(x, y)))) {
    found.push("DUPLICATE_OPTIONS");
  }
  if (!storyHasExactlyTheseFractions(item)) found.push("STORY_MISSING_NUMBERS");
  return found;
}

/** Checks a whole practice set. An empty list means it passed. `quiz` is questions 1 to 8. */
export function checkPractice(items: PracticeQuestion[], rule: Rule, op: Op, quiz: Question[]): Problem[] {
  const problems: Problem[] = [];
  if (items.length !== PRACTICE_COUNT) problems.push({ code: "WRONG_COUNT", questionId: null });
  items.forEach((item, index) => {
    for (const code of checkOne(item, rule, op)) problems.push({ code, questionId: item.id });
    const earlier = [...quiz, ...items.slice(0, index)];
    if (earlier.some((other) => sameSum(other, item))) {
      problems.push({ code: "REPEATED_QUESTION", questionId: item.id });
    }
  });
  return problems;
}
