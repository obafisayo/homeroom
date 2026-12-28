import type { TaskSkill } from "../schemas";

/** Each subject has a board of its own, and the kinds of work that belong on it. The class comes first. */
export const BOARDS = {
  maths: ["maths"],
  design: ["design_class", "design"],
  "photo-editing": ["photo_class", "edit_image"],
  science: ["science"],
  english: ["english"],
} as const satisfies Record<string, TaskSkill[]>;
export type Subject = keyof typeof BOARDS;
export const SUBJECTS = Object.keys(BOARDS) as Subject[];
export const isSubject = (name: string): name is Subject => Object.hasOwn(BOARDS, name);
