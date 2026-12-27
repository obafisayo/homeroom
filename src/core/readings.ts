import { type Question, sameSum } from "./questions";

/** The sum a Checker reads in a story, or null for "unclear". */
export type Sum = Omit<Question, "id">;
export type Reading = Sum | null;

export type Opinion = "WRITER_RIGHT" | "STORY_MISMATCH" | "NEEDS_HUMAN";

const same = (x: Sum, y: Sum) => sameSum({ ...x, id: "" }, { ...y, id: "" });

export const agrees = (reading: Reading, sum: Sum): boolean => reading !== null && same(reading, sum);

/** Settles a story the first Checker disputed, using a second Checker who was not told why. */
export function secondOpinion(writer: Sum, first: Reading, second: Reading): Opinion {
  if (agrees(second, writer)) return "WRITER_RIGHT";
  if (first && agrees(second, first)) return "STORY_MISMATCH";
  return "NEEDS_HUMAN";
}
