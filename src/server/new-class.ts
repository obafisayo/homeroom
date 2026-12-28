import { randomInt } from "node:crypto";
import { FAIR_FROM } from "../core/classroom";
import { classFor, HIDDEN_MISTAKES, type NewClass, type SecretMistake } from "../core/new-class";
import type { Op } from "../core/questions";
import type { Rule } from "../core/rule";
import { HttpError } from "./http";

export type Wanted = { op: Op | null; rule?: Rule };

const LAST_SEED = 9999;
const nextSeed = () => randomInt(FAIR_FROM, LAST_SEED + 1);

/** Makes a class nobody has seen. The network hides a mistake in it, or the teacher does. */
export function makeNewClass({ op, rule }: Wanted): NewClass {
  if (rule) {
    if (!op) throw new HttpError(400, "Choose what the class is doing: adding, subtracting or multiplying.");
    const made = classFor({ ...rule, op, by: "teacher" }, nextSeed);
    if (made) return made;
    throw new HttpError(
      400,
      "That rule cannot be used. It must give a wrong answer, with a top and bottom of 1 or more, on nearly every sum.",
    );
  }
  const pool = HIDDEN_MISTAKES.filter((mistake) => op === null || mistake.op === op);
  const mistake: SecretMistake = { ...pool[randomInt(pool.length)], by: "network" };
  const made = classFor(mistake, nextSeed);
  if (!made) throw new HttpError(500, "The class could not be made. Try again.");
  return made;
}
