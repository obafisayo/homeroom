import type { Rule } from "../rule";
import { type EndingRule, englishLesson, predictEnglish } from "./english";
import { countWrong, type Item, type Lesson, type Predict } from "./lesson";
import { mathsLesson, predictMaths } from "./maths";
import { predictScience, scienceLesson } from "./science";

export type LessonSkill = "maths" | "science" | "english";
export type OpenLesson = {
  lesson: Lesson & { spare: Item[] };
  /** HUB ONLY. What the class really does. */
  truth: Predict;
  predict: (rule: unknown) => Predict;
  /** All that an agent is sent. */
  work: object;
  title: string;
  /** What the letters in a rule stand for. */
  letters: string | null;
  method: string | null;
};

/** Rebuilds a class from its number. */
export function openLesson(skill: LessonSkill, seed: number): OpenLesson {
  if (skill === "maths") {
    const lesson = mathsLesson(seed);
    const { level, name, ask, method } = lesson.about;
    const pattern = ask.replace(/[{}]/g, "");
    const questions = countWrong(lesson);
    return {
      ...{ lesson, truth: predictMaths(lesson.mistake), predict: (rule) => predictMaths(rule as Rule) },
      work: { level, topic: name, pattern, questions },
      ...{ title: `${level} maths: ${name.toLowerCase().replace("pythagoras", "Pythagoras")}`, method },
      letters: `the numbers in \u201c${pattern}\u201d`,
    };
  }
  if (skill === "science") {
    const lesson = scienceLesson(seed);
    const { name, a, b, wanted } = lesson.about;
    return {
      ...{ lesson, truth: predictScience(lesson.mistake), predict: (rule) => predictScience(rule as Rule) },
      work: { topic: name, a, b, wanted, questions: countWrong(lesson) },
      ...{ title: `Science: ${name}`, letters: `a for ${a} and b for ${b}`, method: null },
    };
  }
  const lesson = englishLesson(seed);
  return {
    ...{ lesson, truth: predictEnglish(lesson.mistake) },
    predict: (rule) => predictEnglish(rule as EndingRule),
    work: { topic: lesson.topic, questions: countWrong(lesson) },
    ...{ title: `English: ${lesson.topic}`, letters: null, method: null },
  };
}

/** How many students gave the rule's answer to at least 8 of the 12 questions, as in a fractions class. */
export const studentsWith = ({ items, rows }: Lesson, predict: Predict): number =>
  rows.filter(
    (row) => items.filter((item, i) => row[i] !== item.right && row[i] === predict(item)).length >= 8,
  ).length;
