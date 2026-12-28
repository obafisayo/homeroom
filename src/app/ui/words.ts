import type { Op } from "@/core/questions";
import type { Skill } from "@/core/schemas";
import type { JobView } from "@/hub/view";

export const SIGN: Record<Op, string> = { "+": "+", "-": "\u2212", "*": "\u00d7" };
export const SPOKEN_SIGN: Record<Op, string> = { "+": "plus", "-": "minus", "*": "times" };
export const CLASS_TOPIC: Record<Op, string> = {
  "+": "adding fractions",
  "-": "subtracting fractions",
  "*": "multiplying fractions",
};

export const DOING: Record<Skill, string> = {
  diagnose: "is looking for the mistake",
  write_practice: "is writing 6 questions",
  check_practice: "is checking every story",
  design: "is designing two posters",
  edit_image: "is editing the photo",
  maths: "is looking for the maths mistake",
  design_class: "is looking for the design mistake",
  photo_class: "is looking for the photo editing mistake",
  science: "is looking for the science mistake",
  english: "is looking for the English mistake",
};
export const JOB_TITLE: Record<Skill, string> = {
  diagnose: "Finds the mistake",
  write_practice: "Writes the practice",
  check_practice: "Checks the practice",
  design: "Designs posters",
  edit_image: "Edits photos",
  maths: "Finds harder maths mistakes",
  design_class: "Finds design mistakes",
  photo_class: "Finds photo editing mistakes",
  science: "Finds science mistakes",
  english: "Finds English mistakes",
};
export const TO_HIRE: Record<Skill, string> = {
  diagnose: "someone to find the mistake",
  write_practice: "a writer",
  check_practice: "a checker",
  design: "a designer",
  edit_image: "a photo editor",
  maths: "a maths agent",
  design_class: "a design teacher",
  photo_class: "a photo teacher",
  science: "a science agent",
  english: "an English agent",
};

const NAMES: Record<string, string> = { max: "larger of", min: "smaller of", lcm: "LCM of", gcd: "GCF of" };

/** Writes a formula the way a teacher would: abs(a - c) becomes |a − c|. */
export const plainFormula = (formula: string): string =>
  formula
    .replace(/abs\(([^()]*)\)/g, "|$1|")
    .replace(
      /(max|min|lcm|gcd)\(([^(),]*),\s*([^(),]*)\)/g,
      (_, name, x, y) => `${NAMES[name]} ${x} and ${y}`,
    )
    .replaceAll("*", SIGN["*"])
    .replaceAll("-", SIGN["-"]);

type Member = JobView["team"][number];
type Tone = "pass" | "fail" | "plain";

const ENDED: Record<string, string> = {
  STOPPED_BY_HUMAN: "Stopped",
  CANNOT_MEET_CHECKS: "Declined: could not meet the checks",
  NO_RULE_FOUND: "Declined: found no rule that fits",
  NOT_ENOUGH_EVIDENCE: "Not enough wrong answers to test",
  NEEDS_HUMAN: "The Checkers disagree",
};
const FAILED: Record<string, string> = {
  LOW_COVERAGE: "Failed: the rule missed too many hidden answers",
  MISREAD_CONTROL: "Failed: misread the hub's test story",
  CHECKER_UNRELIABLE: "Failed: misread two or more stories",
  STORY_MISMATCH: "Failed: a story did not match its sum",
};

export function statusOf({ status, reasonCode, skill }: Member): { text: string; tone: Tone } {
  const code = reasonCode ?? "";
  switch (status) {
    case "PASSED":
      return { text: "Passed", tone: "pass" };
    case "FAILED":
      return { text: FAILED[code] ?? `Failed: ${code}`, tone: "fail" };
    case "EXPIRED":
      return { text: "Failed: ran out of time", tone: "fail" };
    case "CANCELLED":
      return { text: ENDED[code] ?? "Stopped", tone: "plain" };
    case "SUBMITTED":
      return {
        text: skill === "write_practice" ? "Handed in, waiting for a checker" : "Handed in",
        tone: "plain",
      };
    default:
      return { text: "Working", tone: "plain" };
  }
}

export const LEFT_OUT: Record<string, string> = {
  NO_SKILL: "does a different job",
  LOW_TRUST: "trust is below 40",
  SAME_OWNER: "same owner as someone on this job",
  ALREADY_TRIED: "already tried on this job",
  AGENT_PAUSED: "paused by a person",
  AGENT_QUARANTINED: "in quarantine",
  NOT_PERMITTED: "not allowed to do this work",
};
