import { z } from "zod";
import { seededRandom } from "../classroom";
import { shuffle } from "../questions";
import { ITEMS, type Item, type Lesson, makeRows } from "./lesson";

const letters = (most: number) => z.string().regex(new RegExp(`^[a-z']{0,${most}}$`));
/** The first case whose ending fits is used: drop some letters, then add some. An empty ending fits every word. */
export const endingRuleSchema = z
  .array(z.strictObject({ ending: letters(4), drop: z.number().int().min(0).max(4), add: letters(4) }))
  .min(1)
  .max(4);
export type EndingRule = z.infer<typeof endingRuleSchema>;
export const englishSchema = z.strictObject({
  rule: endingRuleSchema,
  explanation: z.string().min(1).max(600),
});

const pairs = (text: string) => text.split(" ").map((pair) => pair.split(":") as [string, string]);
const always = (add: string): EndingRule => [{ ending: "", drop: 0, add }];
type Topic = { name: string; ask: string; words: [string, string][]; mistakes: EndingRule[]; method: string };

export const ENGLISH_TOPICS: Topic[] = [
  {
    name: "past tense",
    ask: "Write the past tense",
    method:
      "Check whether the verb is irregular before adding -ed. Learn the common ones in groups, such as sing, swim and run.",
    words: pairs(
      "go:went run:ran make:made take:took come:came give:gave write:wrote fly:flew try:tried carry:carried buy:bought catch:caught teach:taught sing:sang swim:swam drive:drove ride:rode eat:ate see:saw know:knew grow:grew think:thought bring:brought sleep:slept keep:kept cry:cried hide:hid break:broke",
    ),
    mistakes: [
      always("ed"),
      [
        { ending: "e", drop: 0, add: "d" },
        { ending: "", drop: 0, add: "ed" },
      ],
      always("'d"),
    ],
  },
  {
    name: "plurals",
    ask: "Write the plural",
    method:
      "Look at the ending first: -es after s, x, ch or sh, -ies in place of a consonant and y, and -ves for many words in f or fe.",
    words: pairs(
      "box:boxes city:cities leaf:leaves child:children bus:buses baby:babies wolf:wolves dish:dishes lady:ladies knife:knives fox:foxes party:parties half:halves glass:glasses story:stories shelf:shelves brush:brushes puppy:puppies loaf:loaves mouse:mice penny:pennies wife:wives lunch:lunches berry:berries calf:calves man:men",
    ),
    mistakes: [
      always("s"),
      always("'s"),
      [
        { ending: "y", drop: 0, add: "es" },
        { ending: "", drop: 0, add: "s" },
      ],
    ],
  },
];

export function useEndings(rule: EndingRule, word: string): string | null {
  const fit = rule.find(({ ending }) => word.endsWith(ending));
  if (!fit || fit.drop >= word.length) return null;
  return word.slice(0, word.length - fit.drop) + fit.add;
}

const wordIn = (item: Item) => item.ask.split(": ")[1];
export const predictEnglish = (rule: EndingRule) => (item: Item) => useEndings(rule, wordIn(item));

/** The class. `mistake` is HUB ONLY. */
export function englishLesson(seed: number): Lesson & { about: Topic; mistake: EndingRule; spare: Item[] } {
  const random = seededRandom(seed);
  const about = ENGLISH_TOPICS[Math.floor(random() * ENGLISH_TOPICS.length)];
  const mistake = about.mistakes[Math.floor(random() * about.mistakes.length)];
  const telling = about.words.filter(([word, right]) => useEndings(mistake, word) !== right);
  // Words that separate the mistakes go in both blocks, or a nearly right rule could pass by luck.
  const special = (word: string) =>
    new Set(about.mistakes.map((rule) => useEndings(rule, word))).size === about.mistakes.length;
  const mixed = shuffle(telling, random);
  const [some, rest] = [mixed.filter(([w]) => special(w)), mixed.filter(([w]) => !special(w))];
  const seen = shuffle([...some.slice(0, 4), ...rest.slice(0, 4)], random);
  const hidden = shuffle([...some.slice(4, 6), ...rest.slice(4, 6)], random);
  const used = new Set([...seen, ...hidden]);
  const all = [...seen, ...hidden, ...mixed.filter((pair) => !used.has(pair))];
  const items = all.map(([word, right], i) => ({ id: `q${i + 1}`, ask: `${about.ask}: ${word}`, right }));
  const slip = ({ right }: Item) => right + right.at(-1);
  const rows = makeRows(items.slice(0, ITEMS), predictEnglish(mistake), slip, seed + 1);
  return {
    topic: about.name,
    items: items.slice(0, ITEMS),
    rows,
    about,
    mistake,
    spare: items.slice(ITEMS, ITEMS + 4),
  };
}
