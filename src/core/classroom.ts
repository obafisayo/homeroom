import type { Fraction } from "./fraction";
import {
  generateFairQuestions,
  generateQuestions,
  type Question,
  type Random,
  type RuleName,
  rightAnswer,
  shuffle,
  TABLE_RULES,
} from "./questions";
import { applyRule, type Rule } from "./rule";

/** Answers by question id, so they cannot slip out of line when questions are split. */
export type Answers = Record<string, Fraction>;
export type Student = {
  realName: string;
  followsRule: boolean;
  answers: Answers;
};
export type Classroom = {
  seed: number;
  ruleName: RuleName;
  questions: Question[];
  students: Student[];
};

export const QUESTION_COUNT = 12;
export const VISIBLE_COUNT = 8;
/** Classes from this number on use version 2 questions. Earlier classes never change. */
export const FAIR_FROM = 1000;
const FOLLOWERS = 18;
const FOLLOW_RATE = 0.9;
const OTHERS_RIGHT_RATE = 0.88;

// Made-up names. 30 of them, one per student.
const NAMES = [
  "Amara Bell",
  "Ben Carter",
  "Chloe Diaz",
  "Daniel Evans",
  "Elena Ford",
  "Felix Grant",
  "Grace Hall",
  "Hugo Irwin",
  "Isla James",
  "Jonah King",
  "Kira Lopez",
  "Liam Moore",
  "Maya Nash",
  "Noah Owens",
  "Olive Park",
  "Priya Quinn",
  "Quincy Reed",
  "Rosa Smith",
  "Sam Turner",
  "Tessa Underwood",
  "Umar Vance",
  "Violet West",
  "Wyatt Xu",
  "Ximena Young",
  "Yusuf Zane",
  "Zoe Adams",
  "Andre Brooks",
  "Bianca Cole",
  "Caleb Dunn",
  "Dina Ellis",
];

/** Small seeded generator (mulberry32). Not for security, only for repeatable test data. */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A careless error: the right answer with 1 to 3 added to the top. */
function slip(question: Question, random: Random): Fraction {
  const right = rightAnswer(question);
  return { n: right.n + 1 + Math.floor(random() * 3), d: right.d };
}

function answer(question: Question, rule: Rule, followsRule: boolean, random: Random): Fraction {
  if (!followsRule) return random() < OTHERS_RIGHT_RATE ? rightAnswer(question) : slip(question, random);
  if (random() < FOLLOW_RATE) {
    const faulty = applyRule(rule, question);
    if (!faulty) throw new Error(`${rule.top} over ${rule.bottom} gives no answer for ${question.id}`);
    return faulty;
  }
  return random() < 0.5 ? rightAnswer(question) : slip(question, random);
}

/** `mistake` replaces the table rule in a new class. The questions do not depend on it. */
export function makeClassroom(seed: number, ruleName: RuleName, mistake?: Rule | null): Classroom {
  const random = seededRandom(seed);
  const { op } = TABLE_RULES[ruleName];
  const questions =
    seed >= FAIR_FROM
      ? generateFairQuestions(op, [VISIBLE_COUNT, QUESTION_COUNT - VISIBLE_COUNT], random)
      : generateQuestions(op, QUESTION_COUNT, random);
  const students = shuffle(NAMES, random).map((realName, index) => {
    const followsRule = index < FOLLOWERS;
    const answers = Object.fromEntries(
      questions.map((q) => [q.id, answer(q, mistake ?? TABLE_RULES[ruleName], followsRule, random)]),
    );
    return { realName, followsRule, answers };
  });
  // Shuffle again, or the first 18 rows would give the followers away.
  return { seed, ruleName, questions, students: shuffle(students, random) };
}

/** Questions 1 to 8. The only ones an agent may ever receive. */
export const visibleQuestions = (questions: Question[]) => questions.slice(0, VISIBLE_COUNT);

/** Questions 9 to 12. These must never leave the hub. */
export const hiddenQuestions = (questions: Question[]) => questions.slice(VISIBLE_COUNT);
