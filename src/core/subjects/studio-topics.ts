import { type FormulaTopic, over } from "./maths-topics";

type Range = [number, number];
const DESIGN = "Design";
const PHOTO = "Photo editing";

/** Layout choices that have one right answer, so code can prove which habit a class shares. */
export const DESIGN_TOPICS: FormulaTopic[] = [
  {
    ...{ level: DESIGN, name: "Margins" },
    ask: "A poster is {a} cm wide, with a margin of {b} cm on each side. How wide is the space for words, in cm?",
    ...{ numbers: { a: [20, 90] as Range, b: [2, 8] as Range }, right: over("a - 2 * b") },
    method: "Take the margin away twice, once for each side.",
    mistakes: [over("a - b"), over("a"), over("a + 2 * b")],
  },
  {
    ...{ level: DESIGN, name: "Resizing a logo" },
    ask: "A logo is {a} cm wide and {b} cm tall. It must become {c} cm wide without being stretched. How tall will it be, in cm?",
    numbers: { a: [2, 12], b: [2, 12], c: [6, 40] },
    fits: ({ a, c }) => c > a,
    right: over("b * c", "a"),
    method: "Multiply the width and the height by the same number. Never add to them.",
    mistakes: [over("b + c - a"), over("b"), over("a * c", "b")],
  },
  {
    ...{ level: DESIGN, name: "Centering" },
    ask: "A page is {a} cm wide. A picture {b} cm wide must sit in the center. How far is its left edge from the left of the page, in cm?",
    numbers: { a: [20, 60], b: [4, 18] },
    right: over("a - b", "2"),
    method: "Take the picture away from the page, then share what is left between the two sides.",
    mistakes: [over("a", "2"), over("a - b"), over("b", "2")],
  },
  {
    ...{ level: DESIGN, name: "Columns" },
    ask: "{a} equal columns fill a space {c} mm wide, with a gap of {b} mm between columns. How wide is each column, in mm?",
    numbers: { a: [3, 6], b: [4, 12], c: [120, 300] },
    right: over("c - (a - 1) * b", "a"),
    method: "There is one gap fewer than there are columns. Take the gaps away, then share out the rest.",
    mistakes: [over("c - a * b", "a"), over("c", "a"), over("c - b", "a")],
  },
  {
    ...{ level: DESIGN, name: "Even spacing" },
    ask: "{a} photos, each {b} cm wide, hang on a board {c} cm wide. All the gaps are equal, with one at each end too. How wide is a gap, in cm?",
    numbers: { a: [3, 6], b: [4, 9], c: [60, 120] },
    right: over("c - a * b", "a + 1"),
    method:
      "Take the photos away first. With a gap at each end, there is one more gap than there are photos.",
    mistakes: [over("c - a * b", "a - 1"), over("c - a * b", "a"), over("c", "a + 1")],
  },
  {
    ...{ level: DESIGN, name: "Line spacing" },
    ask: "Text is {a} points tall and set with a line spacing of {b}%. How tall are {c} lines, in points?",
    numbers: { a: [10, 40], b: [110, 180], c: [3, 9] },
    right: over("a * b * c", "100"),
    method: "Find the height of one line with its spacing, then multiply by the number of lines.",
    mistakes: [over("a * c"), over("a * b", "100"), over("a * c + b")],
  },
  {
    ...{ level: DESIGN, name: "Readable contrast" },
    ask: "A page gives off {a}% of the light and its words {b}%. Contrast is the lighter plus 5, divided by the darker plus 5. What is it?",
    numbers: { a: [50, 95], b: [2, 30] },
    right: over("a + 5", "b + 5"),
    method: "Add 5 to both before dividing. Aim for at least 4.5, or 3 for large words.",
    mistakes: [over("a", "b"), over("a + 5", "b"), over("a - b")],
  },
];

export const PHOTO_TOPICS: FormulaTopic[] = [
  {
    ...{ level: PHOTO, name: "Brightness" },
    ask: "A photo has an average light of {a}. It should be {b}. How much brightness must be added?",
    numbers: { a: [30, 90], b: [105, 155] },
    right: over("b - a"),
    method: "Add only the difference between the light it has and the light it needs.",
    mistakes: [over("b"), over("a - b"), over("a + b")],
  },
  {
    ...{ level: PHOTO, name: "Cropping to a shape" },
    ask: "A crop is {a} pixels wide. Its shape must be {b} wide to {c} tall. How many pixels tall is it?",
    numbers: { a: [120, 900], b: [2, 9], c: [2, 9] },
    fits: ({ b, c }) => b !== c,
    right: over("a * c", "b"),
    method: "Divide the width by its part of the shape, then multiply by the height's part.",
    mistakes: [over("a * b", "c"), over("a + c - b"), over("a")],
  },
  {
    ...{ level: PHOTO, name: "Cropping around the subject" },
    ask: "A photo is {a} pixels wide. The middle of a face is {c} pixels from the left. A crop {b} pixels wide must have the face in its center. How far from the left does the crop start?",
    numbers: { a: [900, 1600], b: [200, 500], c: [260, 1300] },
    fits: ({ a, b, c }) => 2 * c > b && 2 * c + b < 2 * a,
    right: over("2 * c - b", "2"),
    method: "Start half a crop before the middle of the face. The middle of the photo does not matter.",
    mistakes: [over("a - b", "2"), over("c"), over("c - b")],
  },
  {
    ...{ level: PHOTO, name: "Contrast" },
    ask: "Contrast pushes light away from the middle, which is 128. A spot has a light of {a}. The contrast is set to {b}%. What is its light now?",
    numbers: { a: [90, 170], b: [110, 180] },
    fits: ({ a }) => a !== 128,
    right: over("(a - 128) * b + 12800", "100"),
    method: "Find how far the spot is from 128, stretch that distance, then go back to 128 and add it.",
    mistakes: [over("a * b", "100"), over("a + b - 100"), over("(a - 128) * b", "100")],
  },
  {
    ...{ level: PHOTO, name: "Printing size" },
    ask: "A photo is {a} pixels wide and is printed at {b} pixels for each inch. How many inches wide is the print?",
    numbers: { a: [300, 3000], b: [72, 300] },
    right: over("a", "b"),
    method: "Divide the pixels by the pixels in each inch. Below about 150, prints start to look soft.",
    mistakes: [over("b", "a"), over("a - b"), over("a * b")],
  },
  {
    ...{ level: PHOTO, name: "Making a photo smaller" },
    ask: "A small picture is {a} by {b} pixels. Its width and its height are both cut to {c}%. How many pixels does it have now?",
    numbers: { a: [20, 90], b: [20, 90], c: [10, 90] },
    right: over("a * b * c * c", "10000"),
    method: "Both sides shrink, so use the percentage twice.",
    mistakes: [over("a * b * c", "100"), over("a * b - c"), over("(a + b) * c", "100")],
  },
];
