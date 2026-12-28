import type { Rule } from "../rule";
import { type EndingRule, englishLesson, predictEnglish } from "./english";
import { countWrong, type Item, type Lesson, type Predict } from "./lesson";
import { FORMULA_SKILLS, type FormulaSkill, mathsLesson, predictMaths } from "./maths";
import { predictScience, scienceLesson } from "./science";

export type LessonSkill = FormulaSkill | "science" | "english";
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
  /** How to do it properly, in words and, where there is one, as a formula. */
  method: string;
  right: Rule | null;
};

/** Rebuilds a class from its number. */
export function openLesson(skill: LessonSkill, seed: number): OpenLesson {
  const formula = FORMULA_SKILLS.find((each) => each === skill);
  if (formula) {
    const lesson = mathsLesson(seed, formula);
    const { level, name, ask, method, right } = lesson.about;
    const pattern = ask.replace(/[{}]/g, "");
    const questions = countWrong(lesson);
    return {
      ...{ lesson, truth: predictMaths(lesson.mistake), predict: (rule) => predictMaths(rule as Rule) },
      work: { level, topic: name, pattern, questions },
      title: `${level}${formula === "maths" ? " maths" : ""}: ${name.toLowerCase().replace("pythagoras", "Pythagoras")}`,
      ...{ method, right },
      letters: `the numbers in \u201c${pattern}\u201d`,
    };
  }
  if (skill === "science") {
    const lesson = scienceLesson(seed);
    const { name, a, b, wanted, method, right } = lesson.about;
    return {
      ...{ lesson, truth: predictScience(lesson.mistake), predict: (rule) => predictScience(rule as Rule) },
      work: { topic: name, a, b, wanted, questions: countWrong(lesson) },
      ...{ title: `Science: ${name}`, letters: `a for ${a} and b for ${b}`, method, right },
    };
  }
  const lesson = englishLesson(seed);
  return {
    ...{ lesson, truth: predictEnglish(lesson.mistake) },
    predict: (rule) => predictEnglish(rule as EndingRule),
    work: { topic: lesson.topic, questions: countWrong(lesson) },
    ...{ title: `English: ${lesson.topic}`, letters: null, method: lesson.about.method, right: null },
  };
}

/** How many students gave the rule's answer to at least 8 of the 12 questions, as in a fractions class. */
export const studentsWith = ({ items, rows }: Lesson, predict: Predict): number =>
  rows.filter(
    (row) => items.filter((item, i) => row[i] !== item.right && row[i] === predict(item)).length >= 8,
  ).length;
