import { seededRandom } from "../core/classroom";
import type { PracticeQuestion } from "../core/items";
import { generateQuestions, type Op, type Question, rightAnswer, sameSum } from "../core/questions";
import type { Sum } from "../core/readings";
import { applyRule } from "../core/rule";

// Ready-made work for scripted agents and tests. It uses no AI, so a run is the same every time.

const STORIES: Record<Op, (x: string, y: string) => string> = {
  "+": (x, y) => `Mia ran ${x} of a mile, then ${y} of a mile. How far in total?`,
  "-": (x, y) => `Mia had ${x} of a yard of string. She cut off ${y} of a yard. How much is left?`,
  "*": (x, y) => `A trail is ${x} of a mile. Mia ran ${y} of the trail. How far did she run?`,
};
export const storyFor = ({ a, b, op, c, d }: Sum) => STORIES[op](`${a}/${b}`, `${c}/${d}`);

/** Six correct questions that pass every code check. */
export function goodPractice(
  op: Op,
  rule: { top: string; bottom: string },
  avoid: Question[],
  seed = 99,
): PracticeQuestion[] {
  return generateQuestions(op, 40, seededRandom(seed))
    .filter((q) => rightAnswer(q).d <= 100 && !avoid.some((other) => sameSum(q, other)))
    .slice(0, 6)
    .map((q, index) => {
      const right = rightAnswer(q);
      const faulty = applyRule(rule, q);
      if (!faulty) throw new Error("The rule gives no answer");
      const options = [right, faulty, { n: right.n + 50, d: right.d }, { n: right.n + 60, d: right.d }];
      return {
        ...q,
        id: `p${index + 1}`,
        story: storyFor(q),
        options: options.map((option) => ({ ...option, why: "Because" })),
        answerIndex: 0,
      };
    });
}
