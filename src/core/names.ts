// Characters that look alike. The second group is Cyrillic.
const LOOK_ALIKES: Record<string, string> = {
  "0": "o",
  "1": "i",
  l: "i",
  а: "a",
  в: "b",
  е: "e",
  і: "i",
  к: "k",
  м: "m",
  н: "h",
  о: "o",
  р: "p",
  с: "c",
  т: "t",
  у: "y",
  х: "x",
  ѕ: "s",
  ј: "j",
};

/** Two names are too similar if this gives the same text for both, such as "Proof" and "Pr00f". */
export function nameKey(name: string): string {
  const plain = name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
  return [...plain].map((char) => LOOK_ALIKES[char] ?? char).join("");
}
