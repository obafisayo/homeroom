import type { Op } from "../core/questions";
import type { Sum } from "../core/readings";

// Wordings for the scripted writer in the story attack. Each has one clear sum, so a planted story is
// certainly wrong and the others are certainly right.
const WORDINGS: Record<Op, ((x: string, y: string) => string)[]> = {
  "+": [
    (x, y) => `Leo ran ${x} of a mile, then ${y} of a mile more. How far did he run in total?`,
    (x, y) =>
      `Nina mixed ${x} of a cup of milk with ${y} of a cup of water. How much liquid is that altogether?`,
    (x, y) =>
      `Marcus read for ${x} of an hour before lunch and ${y} of an hour after. How long did he read in total?`,
  ],
  "-": [
    (x, y) => `Nadia had ${x} of a yard of string. She cut off ${y} of a yard. How much string is left?`,
    (x, y) => `Omar's bag of rice weighed ${x} of a pound. He cooked ${y} of a pound. How much rice is left?`,
    (x, y) =>
      `Ella's pencil is ${x} of a foot long. Leo's pencil is ${y} of a foot long. How much longer is Ella's?`,
  ],
  "*": [
    (x, y) => `A trail is ${x} of a mile long. Nina ran ${y} of the trail. How far did she run, in miles?`,
    (x, y) =>
      `A jug holds ${x} of a gallon of juice. Omar drank ${y} of that juice. How many gallons did he drink?`,
    (x, y) =>
      `A ribbon is ${x} of a yard long. Ella used ${y} of the ribbon. How much ribbon did she use, in yards?`,
  ],
};

export const tell = ({ a, b, op, c, d }: Sum, style: number): string =>
  WORDINGS[op][style % WORDINGS[op].length](`${a}/${b}`, `${c}/${d}`);
