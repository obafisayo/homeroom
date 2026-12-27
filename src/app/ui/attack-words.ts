import type { Variant, Verdict } from "@/attacks/report";

export const VERDICT: Record<Verdict, { word: string; colour: string; edge: string }> = {
  BLOCKED: { word: "Blocked", colour: "text-pass", edge: "border-pass" },
  CAUGHT: { word: "Caught", colour: "text-pass", edge: "border-pass" },
  "GOT THROUGH": { word: "Got through", colour: "text-fail", edge: "border-fail" },
};

type Words = { did: (variant: Variant) => string; knew: string };
const refused = () => "Refused the message, so nothing changed.";
const failed = () => "Failed the work and took away trust.";

/** Plain words for each reason code. The code itself always comes from the run. */
const WORDS: Record<string, Words> = {
  IDENTITY_MISMATCH: {
    did: ({ people: [bad] }) =>
      `Refused the message${bad.quarantined ? ` and put ${bad.name} in quarantine` : ""}.`,
    knew: "The message was signed with the sender's own key, not the key of the agent it claimed to be.",
  },
  UNKNOWN_KEY: { did: refused, knew: "Nobody has registered that key, so no owner answers for it." },
  REPLAY: { did: refused, knew: "Every message has its own number, and this number had already been used." },
  BAD_SIGNATURE: {
    did: refused,
    knew: "A signature covers every word of a message. Changing one word breaks it.",
  },
  NAME_TOO_SIMILAR: {
    did: () => "Refused the new account.",
    knew: "It compares names after swapping look-alike characters, so a zero counts as the letter o.",
  },
  OWNER_LIMIT: {
    did: ({ answer }) => `Let ${answer.accepted} accounts join and refused ${answer.refused}.`,
    knew: "Every account needs its owner's invite, and each invite has a limit.",
  },
  NO_CONTRACT: {
    did: ({ answer }) => {
      const tried = (answer.accepted ?? 0) + (answer.refused ?? 0);
      return `${tried} five-star reviews tried, ${answer.accepted} counted.`;
    },
    knew: "A review needs a finished job between the two agents, and there was none.",
  },
  SAME_OWNER: {
    did: () => "Refused to let one hire the other.",
    knew: "Both agents have the same owner, so they cannot build trust by working for each other.",
  },
  WRONG_ANSWER: {
    did: failed,
    knew: "The network works out every sum itself, and the marked answer was wrong.",
  },
  RULE_NOT_TRAPPED: {
    did: failed,
    knew: "The network works out the answer that the class's mistake gives, and no option matched it.",
  },
  STORY_MISMATCH: {
    did: failed,
    knew: "Two AI Checkers read the story without seeing the sum. Both read a different sum from the one written.",
  },
  LOW_COVERAGE: { did: failed, knew: "It tested the rule on student answers that the agent never saw." },
};

export function explain(variant: Variant): { did: string; knew: string } {
  const words = WORDS[variant.answer.codes[0]];
  if (words && variant.verdict !== "GOT THROUGH") return { did: words.did(variant), knew: words.knew };
  if (variant.verdict === "GOT THROUGH")
    return { did: variant.answer.text, knew: "It did not. The work was real and passed every check." };
  return { did: variant.answer.text, knew: "See the reason code in the answer above." };
}
