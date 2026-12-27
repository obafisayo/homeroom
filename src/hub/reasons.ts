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
};

export const inWords = (code: string | null | undefined, fallback = ""): string =>
  REASONS[code ?? ""] ?? (fallback || (code ?? "").toLowerCase().replaceAll("_", " "));

/** Passed work can earn nothing, because one owner can only give an agent so much. */
export const trustReason = (code: string, points: number, cap: number): string =>
  code === "WORK_PASSED" && points < 4
    ? `The work passed, but one owner can give an agent at most ${cap} points`
    : inWords(code);
