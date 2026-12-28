import { type Fraction, sameValue } from "./fraction";
import type { Skill } from "./schemas";

// What a teacher can ask an agent about its finished work.

export type Topic = "why" | "teach" | "wrong" | "hint" | "hardest" | "own";
export type Ask = { topic: Topic; item: number | null; text: string };
export const MAX_ASK = 300;
export const MAX_SAY = 600;

/** The ready-made questions. Each has a saved answer for the recorded classes. */
export function readyAsks(skill: Skill, questions: number): Ask[] {
  const one = (topic: Topic, text: string): Ask => ({ topic, item: null, text });
  if (skill === "design" || skill === "edit_image")
    return [
      one("why", "Why did you do it this way?"),
      one("teach", "How can I teach students to do this?"),
      one("wrong", "What is the most common way to get this wrong?"),
    ];
  if (skill === "check_practice") return [one("hardest", "Which story was hardest to read, and why?")];
  if (skill === "write_practice")
    return Array.from({ length: questions }, (_, i) => ({
      topic: "hint",
      item: i + 1,
      text: `Give a hint for question ${i + 1} without giving the answer.`,
    }));
  return [
    one("why", "What made you think this is the mistake?"),
    one("teach", "How can I explain this mistake to the class?"),
    one("wrong", "What would show that you are wrong?"),
  ];
}

/** True if the text has all the numbers of a question, or the word it asks about. */
export function mentionsItem(text: string, ask: string): boolean {
  const word = ask.split(": ")[1];
  const words = new Set<string>(text.toLowerCase().match(/[a-z']+|\d+/g));
  const numbers = ask.match(/\d+/g) ?? [];
  return word ? words.has(word) : numbers.length > 1 && numbers.every((number) => words.has(number));
}

const fractionsIn = (text: string): Fraction[] =>
  [...text.matchAll(/(\d{1,4})\s*\/\s*(\d{1,4})/g)].map(([, n, d]) => ({ n: Number(n), d: Number(d) }));

/** True if a hint gives the answer away, in any form: 6/8 gives away 3/4. */
export const givesAnswer = (text: string, answer: Fraction): boolean =>
  fractionsIn(text).some((f) => f.d > 0 && sameValue(f, answer));

/** True if the text has both fractions of a sum, in either order. Used to keep hidden questions hidden. */
export function mentionsSum(text: string, { a, b, c, d }: { a: number; b: number; c: number; d: number }) {
  const found = fractionsIn(text);
  const has = (n: number, bottom: number) => found.some((f) => f.n === n && f.d === bottom);
  return has(a, b) && has(c, d);
}
