import { heightFor, type Look, PAGE, type Text, type Words } from "./poster";

export const START_WORDS: Words = {
  title: "Art Show",
  when: "Friday, 5 pm",
  where: "Main hall",
  call: "Come and see",
};

const text = (part: Text["part"], y: number, size: number, colour: string, align: Text["align"]): Text => ({
  ...{ part, x: 50, y, w: 500, h: 60, size, colour, align },
});
const band = (y: number, h: number, fill: string) => ({ x: 0, y, w: PAGE.width, h, fill, oval: false });

/** Layouts a person can start from. Each passes every check with the words above. */
export const START_LOOKS: { name: string; look: Look }[] = [
  {
    name: "Bold band",
    look: {
      background: "#FFFFFF",
      shapes: [band(0, 330, "#1B2A4E"), band(770, 30, "#1B2A4E")],
      texts: [
        text("title", 90, 88, "#FFFFFF", "left"),
        text("when", 390, 42, "#1B2A4E", "left"),
        text("where", 490, 42, "#1B2A4E", "left"),
        text("call", 640, 34, "#1B2A4E", "left"),
      ],
    },
  },
  {
    name: "Night",
    look: {
      background: "#101A33",
      shapes: [
        { x: 200, y: 60, w: 200, h: 200, fill: "#F2C14E", oval: true },
        { x: 240, y: 45, w: 180, h: 180, fill: "#101A33", oval: true },
      ],
      texts: [
        text("title", 310, 84, "#FFFFFF", "center"),
        text("when", 470, 38, "#F2C14E", "center"),
        text("where", 550, 38, "#F2C14E", "center"),
        text("call", 670, 32, "#FFFFFF", "center"),
      ],
    },
  },
  {
    name: "Leaf green",
    look: {
      background: "#DDEFE0",
      shapes: [
        { x: 0, y: 560, w: 600, h: 240, fill: "#1D4D34", oval: false },
        { x: 40, y: 40, w: 520, h: 16, fill: "#1D4D34", oval: false },
      ],
      texts: [
        text("title", 110, 96, "#143D28", "left"),
        text("when", 330, 40, "#143D28", "left"),
        text("where", 420, 40, "#143D28", "left"),
        text("call", 640, 40, "#FFFFFF", "left"),
      ],
    },
  },
];

/** Gives every box the height its words need, so a person never has to set one. */
export const fitted = (look: Look, words: Words): Look => ({
  ...look,
  texts: look.texts.map((each) => ({ ...each, h: heightFor(each, words[each.part]) ?? each.h })),
});

/** Moves a box, and keeps it on the page. */
export function moveTo<B extends { x: number; y: number; w: number; h: number }>(
  box: B,
  x: number,
  y: number,
): B {
  const within = (value: number, most: number) => Math.round(Math.max(0, Math.min(most, value)));
  return { ...box, x: within(x, PAGE.width - box.w), y: within(y, PAGE.height - box.h) };
}
