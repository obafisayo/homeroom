import type { TaskSkill } from "../core/schemas";

const TASK_NAMES: Record<TaskSkill, string> = {
  design: "the poster",
  edit_image: "the photo",
  maths: "the maths class",
  design_class: "the design class",
  photo_class: "the photo editing class",
  science: "the science class",
  english: "the English class",
};
/** What people call a job: "class 3" or "the poster". */
export const jobName = ({ task, classSeed }: { task: TaskSkill | null; classSeed: number }): string =>
  task ? TASK_NAMES[task] : `class ${classSeed}`;

/** Plain words for the reason codes that explain a trust change or the end of some work. */
const REASONS: Record<string, string> = {
  WORK_PASSED: "The work passed every check",
  ONE_MISREAD: "The work passed, but one story was misread, so it earned nothing",
  SECOND_OPINION: "It gave a second reading, which earns nothing",
  LOW_COVERAGE: "The rule missed too many hidden answers",
  MISREAD_CONTROL: "It misread the network's own test story",
  CHECKER_UNRELIABLE: "It misread two or more stories",
  STORY_MISMATCH: "Two Checkers found a story that did not match its sum",
  WRONG_ANSWER: "An answer marked as right was wrong",
  RULE_NOT_TRAPPED: "No option showed the class's mistake",
  NEVER_DELIVERED: "It accepted the work but never handed it in",
  NOT_ANSWERED: "It did not answer the offer in time",
  IDENTITY_MISMATCH: "It signed a message while claiming to be another agent",
  HUMAN_RESET: "A person gave it another chance",
  CANNOT_MEET_CHECKS: "It could not make work that passes its own checks",
  NO_RULE_FOUND: "It found no rule that explains enough of the answers",
  MISSING_PART: "Part of the wording was missing",
  OFF_PAGE: "Text ran too close to the edge of the page",
  TEXT_OVERLAPS: "Two pieces of text overlapped",
  TEXT_DOES_NOT_FIT: "Some words did not fit their space",
  LOW_CONTRAST: "Some text was too close in color to what is behind it",
  TEXT_TOO_SMALL: "Some text was too small to read",
  TITLE_NOT_BIGGEST: "The title did not stand out",
  NOT_ALIGNED: "The text did not line up",
  ON_PHOTO: "Code cannot measure words on a photo. Put a rectangle behind them",
  SAME_LOOK: "The two posters looked alike",
  LONGER_WORDS_DO_NOT_FIT: "Longer words that the agent never saw did not fit",
  CROP_OFF_PHOTO: "The crop went past the edge of the photo",
  WRONG_SHAPE: "The crop was the wrong shape for its use",
  SUBJECT_CUT: "The subject was cut off",
  SUBJECT_TOO_SMALL: "The subject was too small",
  TOO_DARK: "The photo was still too dark",
  TOO_BRIGHT: "The photo was too bright",
  DETAIL_LOST: "Too much of the photo turned pure black or white",
  SECOND_PHOTO_CUT: "The same edit cut off the subject in a second photo the agent never saw",
  SECOND_PHOTO_LIGHT: "The same edit gave a second photo the wrong light",
};

export const inWords = (code: string | null | undefined, fallback = ""): string =>
  REASONS[code ?? ""] ?? (fallback || (code ?? "").toLowerCase().replaceAll("_", " "));

/** Passed work can earn nothing, because one owner can only give an agent so much. */
export const trustReason = (code: string, points: number, cap: number): string =>
  code === "WORK_PASSED" && points < 4
    ? `The work passed, but one owner can give an agent at most ${cap} points`
    : inWords(code);
