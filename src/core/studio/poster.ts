import { z } from "zod";
import { seededRandom } from "../classroom";
import { contrast, luminance, parseHex } from "./colour";

/** The page, in units. The screen scales it. */
export const PAGE = { width: 600, height: 800 };
export const PARTS = ["title", "when", "where", "call"] as const;
export type Part = (typeof PARTS)[number];
export type Words = Record<Part, string>;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const place = {
  x: z.number().min(0).max(PAGE.width),
  y: z.number().min(0).max(PAGE.height),
  w: z.number().min(1).max(PAGE.width),
  h: z.number().min(1).max(PAGE.height),
};
/** Words are named by part, never typed by the agent, so a poster cannot say anything else. */
export const lookSchema = z.strictObject({
  background: hex,
  shapes: z.array(z.strictObject({ ...place, fill: hex, oval: z.boolean() })).max(5),
  texts: z
    .array(
      z.strictObject({
        ...place,
        part: z.enum(PARTS),
        size: z.number().min(8).max(160),
        colour: hex,
        align: z.enum(["left", "center"]),
      }),
    )
    .max(PARTS.length),
});
export const looksSchema = z.strictObject({ looks: z.array(lookSchema).length(2) });
export type Look = z.infer<typeof lookSchema>;
export type Text = Look["texts"][number];
export type Box = { x: number; y: number; w: number; h: number };

const EVENTS: { shown: Words; hidden: Words }[] = [
  {
    shown: { title: "Science Fair", when: "Friday, 4 pm", where: "Main hall", call: "Bring a friend" },
    hidden: {
      title: "Spring Science Fair",
      when: "Wednesday, 4:30 pm",
      where: "Sports hall, door B",
      call: "Bring a friend or parent",
    },
  },
  {
    shown: { title: "Book Swap", when: "Monday, 9 am", where: "Library", call: "Swap a book" },
    hidden: {
      title: "Summer Book Swap",
      when: "Thursday, 9:15 am",
      where: "Library, floor 2",
      call: "Swap a book you love",
    },
  },
  {
    shown: { title: "Chess Night", when: "Tuesday, 6 pm", where: "Room 12", call: "All levels welcome" },
    hidden: {
      title: "Family Chess Night",
      when: "Wednesday, 6:15 pm",
      where: "Room 12 and 14",
      call: "All ages and levels welcome",
    },
  },
  {
    shown: { title: "Garden Day", when: "Saturday, 10 am", where: "School garden", call: "Wear old shoes" },
    hidden: {
      title: "Autumn Garden Day",
      when: "Saturday, 10:30 am",
      where: "Garden behind the gym",
      call: "Wear old shoes and gloves",
    },
  },
];

/** The brief an agent gets, and the longer words it never sees. */
export const posterBrief = (seed: number) => EVENTS[Math.floor(seededRandom(seed)() * EVENTS.length)];

/** The most letters any part can ever have. The brief says so, to be fair to the agent. */
export const MOST_LETTERS = 28;

export const LINE = 1.2;
/** A cautious width for one letter, so text that fits here also fits on screen. */
const LETTER = 0.58;

/** Breaks words into lines the way the page draws them. */
export function linesOf(words: string, size: number, width: number): string[] {
  const most = Math.max(1, Math.floor(width / (size * LETTER)));
  const lines: string[] = [];
  for (const word of words.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && `${last} ${word}`.length <= most) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** How high a box these words need, or null when one word is wider than the box. */
export function heightFor(text: Text, words: string): number | null {
  const lines = linesOf(words, text.size, text.w);
  const widest = Math.max(...lines.map((line) => line.length * text.size * LETTER));
  return widest <= text.w ? Math.ceil(lines.length * text.size * LINE) : null;
}
const fits = (text: Text, words: string) => (heightFor(text, words) ?? Number.POSITIVE_INFINITY) <= text.h;
const overlap = (p: Box, q: Box) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
const covers = (p: Box, q: Box) =>
  p.x <= q.x && p.y <= q.y && p.x + p.w >= q.x + q.w && p.y + p.h >= q.y + q.h;

/** Every colour that could be behind some of this text. Later shapes are drawn on top. */
function behind(text: Text, { background, shapes }: Look): string[] {
  const found: string[] = [];
  for (const shape of [...shapes].reverse()) {
    if (!overlap(shape, text)) continue;
    found.push(shape.fill);
    // An oval leaves its corners open, so what is under it still counts.
    if (!shape.oval && covers(shape, text)) return found;
  }
  return [...found, background];
}

export const MARGIN = 30;
export const SMALLEST = 24;
export const LEAST_CONTRAST = 4.5;
export type PosterCode =
  | "MISSING_PART"
  | "OFF_PAGE"
  | "TEXT_OVERLAPS"
  | "TEXT_DOES_NOT_FIT"
  | "LOW_CONTRAST"
  | "TEXT_TOO_SMALL"
  | "TITLE_NOT_BIGGEST"
  | "NOT_ALIGNED"
  | "ON_PHOTO"
  | "SAME_LOOK"
  | "LONGER_WORDS_DO_NOT_FIT";
export type PosterProblem = { look: number; part: Part | null; code: PosterCode; more?: string };

function checkLook(look: Look, words: Words, index: number): PosterProblem[] {
  const found: PosterProblem[] = [];
  const add = (code: PosterCode, part: Part | null = null, more?: string) =>
    found.push({ look: index + 1, part, code, ...(more ? { more } : {}) });
  const { texts } = look;
  for (const part of PARTS) if (texts.filter((t) => t.part === part).length !== 1) add("MISSING_PART", part);
  texts.forEach((text, i) => {
    const inside = { x: MARGIN, y: MARGIN, w: PAGE.width - 2 * MARGIN, h: PAGE.height - 2 * MARGIN };
    if (!covers(inside, text)) add("OFF_PAGE", text.part);
    if (texts.slice(i + 1).some((other) => overlap(text, other))) add("TEXT_OVERLAPS", text.part);
    if (!fits(text, words[text.part])) {
      const height = heightFor(text, words[text.part]);
      add("TEXT_DOES_NOT_FIT", text.part, height ? `needs a height of ${height}` : "a word is too wide");
    }
    if (text.size < SMALLEST) add("TEXT_TOO_SMALL", text.part);
    const [worst] = behind(text, look)
      .map((under) => ({ under, ratio: contrast(text.colour, under) }))
      .sort((one, two) => one.ratio - two.ratio);
    if (worst.ratio < LEAST_CONTRAST)
      add("LOW_CONTRAST", text.part, `${worst.ratio.toFixed(1)} to 1 on ${worst.under}`);
  });
  const title = texts.find((t) => t.part === "title");
  const others = texts.filter((t) => t.part !== "title").map((t) => t.size);
  if (title && title.size < 1.4 * Math.max(0, ...others)) add("TITLE_NOT_BIGGEST", "title");
  // Text lines up on its left edge, or on its middle.
  const edges = new Set(
    texts.map((t) => (t.align === "left" ? `L${Math.round(t.x)}` : `C${Math.round(t.x + t.w / 2)}`)),
  );
  if (edges.size > 1) add("NOT_ALIGNED");
  return found;
}

const apart = (one: string, two: string) => {
  const [p, q] = [parseHex(one), parseHex(two)];
  return Math.hypot(...p.map((value, i) => value - q[i]));
};

/** Words on a person's photo. Its colors change from place to place, so contrast there cannot be measured. */
export const wordsOnPhoto = ({ texts, shapes }: Look, photo: Box): PosterProblem[] =>
  texts
    .filter((text) => overlap(text, photo) && !shapes.some((shape) => !shape.oval && covers(shape, text)))
    .map(({ part }) => ({ look: 1, part, code: "ON_PHOTO" as const }));

/** Checks both looks against the words in the brief. The agent runs this too. */
export function checkPoster(looks: Look[], words: Words): PosterProblem[] {
  const found = looks.flatMap((look, index) => checkLook(look, words, index));
  const [one, two] = looks;
  if (one && two && apart(one.background, two.background) < 60)
    found.push({ look: 2, part: null, code: "SAME_LOOK" });
  return found;
}

/** HUB ONLY. The same posters with words the agent never saw. */
export const checkLongerWords = (looks: Look[], hidden: Words): PosterProblem[] =>
  looks.flatMap((look, index) =>
    look.texts
      .filter((text) => !fits(text, hidden[text.part]))
      .map(({ part }) => ({ look: index + 1, part, code: "LONGER_WORDS_DO_NOT_FIT" as const })),
  );

/** What can be said about a look without judging it. Used to describe what a teacher picks. */
export function describeLook({ background, texts, shapes }: Look): string[] {
  const [r, , b] = parseHex(background);
  return [
    luminance(background) < 0.2 ? "dark background" : "light background",
    texts[0]?.align === "center" ? "centered text" : "text on the left",
    r > b + 15 ? "warm colors" : b > r + 15 ? "cool colors" : "neutral colors",
    shapes.length > 2 ? "several shapes" : "few shapes",
  ];
}
