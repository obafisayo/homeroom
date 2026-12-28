import type { Rule, Vars } from "../rule";

/** Nigerian levels, from the first year of junior secondary to direct entry into university. */
export const LEVELS = ["JSS1", "JSS2", "JSS3", "SS1", "SS2", "SS3", "JUPEB"] as const;
export type Level = (typeof LEVELS)[number];
type Range = [number, number];
/** `ask` holds {a} to {d}. `mistakes` are real ones that students make, and are HUB ONLY. */
export type FormulaTopic = {
  /** A school level, or the skill it belongs to. */
  level: string;
  name: string;
  ask: string;
  numbers: Partial<Record<keyof Vars, Range>>;
  fits?: (numbers: Vars) => boolean;
  right: Rule;
  /** For the teacher, once the mistake is found. */
  method: string;
  mistakes: Rule[];
};

export const over = (top: string, bottom = "1"): Rule => ({ top, bottom });
const small: Range = [2, 9];

export const MATHS_TOPICS: (FormulaTopic & { level: Level })[] = [
  {
    ...{ level: "JSS1", name: "Order of operations", ask: "Work out {a} + {b} \u00d7 {c}." },
    ...{ numbers: { a: [2, 15], b: small, c: small }, right: over("a + b * c") },
    method: "Multiply before adding.",
    mistakes: [over("(a + b) * c"), over("a * b + c"), over("a + b + c")],
  },
  {
    ...{ level: "JSS1", name: "Negative numbers", ask: "Work out \u2212{a} \u2212 {b}." },
    ...{ numbers: { a: [2, 20], b: [2, 20] }, right: over("0 - a - b") },
    method: "Start at the negative number and keep going down.",
    mistakes: [over("a + b"), over("b - a"), over("a - b")],
  },
  {
    ...{ level: "JSS1", name: "Dividing fractions", ask: "Work out {a}/{b} \u00f7 {c}/{d}." },
    ...{ numbers: { a: [1, 8], b: small, c: [1, 8], d: small }, fits: (n) => n.a < n.b && n.c < n.d },
    right: over("a * d", "b * c"),
    method: "Turn the second fraction upside down, then multiply.",
    mistakes: [over("a * c", "b * d"), over("b * c", "a * d"), over("a * d + b * c", "b * d")],
  },
  {
    ...{ level: "JSS2", name: "Simple equations", ask: "Solve {a}x + {b} = {c}." },
    ...{ numbers: { a: small, b: [1, 12], c: [14, 50] }, right: over("c - b", "a") },
    method: "Subtract the number from both sides, then divide.",
    mistakes: [over("c + b", "a"), over("c - b - a"), over("(c - b) * a")],
  },
  {
    ...{ level: "JSS2", name: "Percentage increase", ask: "Increase {a} by {b}%." },
    ...{ numbers: { a: [20, 200], b: [5, 60] }, right: over("a * (100 + b)", "100") },
    method: "Find the percentage of the number, then add it on.",
    mistakes: [over("a + b"), over("a * b", "100"), over("a * (100 - b)", "100")],
  },
  {
    ...{ level: "JSS3", name: "Simple interest" },
    ask: "Find the simple interest on \u20a6{a} at {b}% a year for {c} years, in naira.",
    ...{ numbers: { a: [100, 900], b: [2, 15], c: [2, 8] }, right: over("a * b * c", "100") },
    method: "Multiply the money, the rate and the years, then divide by 100.",
    mistakes: [over("a * b", "100"), over("a * b * c"), over("a * (100 + b * c)", "100")],
  },
  {
    ...{ level: "JSS3", name: "Pythagoras" },
    ask: "The short sides of a right triangle are {a} cm and {b} cm. What is the square of the longest side?",
    ...{ numbers: { a: [3, 15], b: [3, 15] }, right: over("a * a + b * b") },
    method: "Square each short side, then add.",
    mistakes: [over("(a + b) * (a + b)"), over("2 * a + 2 * b"), over("a + b")],
  },
  {
    ...{
      level: "JSS3",
      name: "Factors and expressions",
      ask: "Find the value of {a}(x \u2212 {b}) when x = {c}.",
    },
    ...{ numbers: { a: small, b: small, c: [2, 20] }, right: over("a * (c - b)") },
    method: "Work out the bracket first, then multiply all of it.",
    mistakes: [over("a * c - b"), over("a * (c + b)"), over("a + c - b")],
  },
  {
    ...{ level: "SS1", name: "Laws of indices" },
    ask: "x^{a} \u00d7 x^{b} \u00f7 x^{c} is a single power of x. What is the power?",
    ...{ numbers: { a: small, b: small, c: [2, 7] }, right: over("a + b - c") },
    method: "Add the powers when multiplying and subtract them when dividing.",
    mistakes: [over("a * b - c"), over("a + b + c"), over("a * b", "c")],
  },
  {
    ...{ level: "SS1", name: "Gradient of a line" },
    ask: "What is the gradient of the line through ({a}, {b}) and ({c}, {d})?",
    ...{ numbers: { a: [1, 9], b: [1, 15], c: [2, 16], d: [1, 15] }, fits: (n) => n.c > n.a && n.b !== n.d },
    right: over("d - b", "c - a"),
    method: "Divide the change in y by the change in x.",
    mistakes: [over("c - a", "d - b"), over("d + b", "c + a"), over("b - d", "c - a")],
  },
  {
    ...{
      level: "SS1",
      name: "Changing number bases",
      ask: "The number written {a}{b}{c} is in base {d}. What is it in base ten?",
    },
    ...{ numbers: { a: [1, 5], b: [1, 5], c: [1, 5], d: [6, 9] }, right: over("a * d * d + b * d + c") },
    method: "Multiply the digits by the base squared, the base and 1, then add.",
    mistakes: [over("a * d + b * d + c"), over("a + b * d + c * d * d"), over("(a + b + c) * d")],
  },
  {
    ...{ level: "SS2", name: "Arithmetic sequences" },
    ask: "A sequence starts at {a} and goes up by {b} each time. What is term number {c}?",
    ...{ numbers: { a: [2, 20], b: small, c: [6, 25] }, right: over("a + (c - 1) * b") },
    method: "The first term already counts, so add the step one time fewer than the term number.",
    mistakes: [over("a + c * b"), over("a * (c - 1) + b"), over("(a + b) * (c - 1)")],
  },
  {
    ...{ level: "SS2", name: "Roots of a quadratic" },
    ask: "What is the sum of the roots of {a}x\u00b2 + {b}x + {c} = 0?",
    ...{ numbers: { a: small, b: [3, 20], c: small }, right: over("0 - b", "a") },
    method: "The sum of the roots is minus the middle number over the first.",
    mistakes: [over("b", "a"), over("c", "a"), over("0 - b", "2 * a")],
  },
  {
    ...{ level: "SS2", name: "Probability without replacement" },
    ask: "A bag has {a} red and {b} blue balls. Two are taken without putting any back. What is the probability that both are red?",
    ...{ numbers: { a: [3, 12], b: [2, 12] }, right: over("a * (a - 1)", "(a + b) * (a + b - 1)") },
    method: "One red ball is gone for the second draw, so both numbers go down by 1.",
    mistakes: [
      over("a * a", "(a + b) * (a + b)"),
      over("a * (a - 1)", "(a + b) * (a + b)"),
      over("2 * a", "a + b"),
    ],
  },
  {
    ...{ level: "SS3", name: "Differentiation" },
    ask: "y = {a}x\u00b3 + {b}x. What is the gradient when x = {c}?",
    ...{ numbers: { a: [2, 7], b: small, c: [2, 6] }, right: over("3 * a * c * c + b") },
    method: "Multiply by the power, then take 1 from the power.",
    mistakes: [over("a * c * c + b"), over("3 * a * c * c * c + b"), over("3 * a * c * c + b * c")],
  },
  {
    ...{ level: "SS3", name: "Sum of a series" },
    ask: "A sequence starts at {a} and goes up by {b} each time. What is the sum of the first {c} terms?",
    ...{ numbers: { a: [2, 15], b: small, c: [5, 20] }, right: over("c * (2 * a + (c - 1) * b)", "2") },
    method: "Add the first and last terms, multiply by how many there are, then halve.",
    mistakes: [over("c * (2 * a + c * b)", "2"), over("c * (2 * a + (c - 1) * b)"), over("a + (c - 1) * b")],
  },
  {
    ...{ level: "SS3", name: "Remainder theorem" },
    ask: "What is the remainder when x\u00b2 + {a}x + {b} is divided by x \u2212 {c}?",
    ...{ numbers: { a: [2, 12], b: [1, 15], c: small }, right: over("c * c + a * c + b") },
    method: "Put x equal to the number that makes the divisor zero.",
    mistakes: [over("c * c - a * c + b"), over("b"), over("2 * c + a * c + b")],
  },
  {
    ...{ level: "JUPEB", name: "Definite integrals" },
    ask: "Integrate {a}x\u00b2 + {b} from x = 0 to x = {c}.",
    ...{ numbers: { a: [2, 10], b: [1, 12], c: [2, 6] }, right: over("a * c * c * c + 3 * b * c", "3") },
    method: "Add 1 to the power and divide by the new power. A number on its own gains an x.",
    mistakes: [over("a * c * c * c + b * c"), over("2 * a * c"), over("a * c * c * c + 3 * b", "3")],
  },
  {
    ...{ level: "JUPEB", name: "Product rule" },
    ask: "y = ({a}x + {b})({c}x + {d}). What is dy/dx when x = 1?",
    ...{ numbers: { a: small, b: small, c: small, d: small }, right: over("a * (c + d) + c * (a + b)") },
    method: "Differentiate one bracket at a time and add the two results.",
    mistakes: [over("a * c"), over("a * (c + d)"), over("a * (c + d) - c * (a + b)")],
  },
  {
    ...{ level: "JUPEB", name: "Chain rule", ask: "y = ({a}x + {b})\u00b2. What is dy/dx when x = {c}?" },
    ...{ numbers: { a: small, b: small, c: [1, 8] }, right: over("2 * a * (a * c + b)") },
    method: "Differentiate the outside, then multiply by the derivative of the bracket.",
    mistakes: [over("2 * (a * c + b)"), over("2 * a * c"), over("a * (a * c + b)")],
  },
  {
    ...{ level: "JUPEB", name: "Determinant of a matrix" },
    ask: "What is the determinant of the 2 by 2 matrix with top row {a}, {b} and bottom row {c}, {d}?",
    ...{ numbers: { a: [1, 12], b: [1, 12], c: [1, 12], d: [1, 12] }, right: over("a * d - b * c") },
    method: "Multiply down each diagonal and subtract.",
    mistakes: [over("a * d + b * c"), over("a * b - c * d"), over("a * c - b * d")],
  },
  {
    ...{ level: "JUPEB", name: "Complex numbers" },
    ask: "What is the real part of ({a} + {b}i)({c} + {d}i)?",
    ...{ numbers: { a: small, b: small, c: small, d: small }, right: over("a * c - b * d") },
    method: "i squared is \u22121, so the last product is taken away.",
    mistakes: [over("a * c + b * d"), over("a * c"), over("a * d + b * c")],
  },
];
