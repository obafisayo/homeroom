import { hiddenQuestions, seededRandom, visibleQuestions } from "../core/classroom";
import { type PracticeQuestion, plainStory } from "../core/items";
import { generateQuestions, type Op, type Question, type Random, sameSum, shuffle } from "../core/questions";
import type { Sum } from "../core/readings";
import type { Diagnosis } from "../core/schemas";
import { contractNumber, contractsOfJob, HUB } from "./contracts";
import type { Contract, Hub, Job } from "./db";
import { getJob, loadClass } from "./jobs";
import { buildTaskWork } from "./tasks";

/** For each story: which question it came from (null for the control) and the sum it should be. */
export type StoryKey = Record<string, { questionId: string | null; sum: Sum }>;

/** Saved on the contract. Only `work` is ever sent. `key` stays in the hub. */
export type ContractInput = { work: unknown; key: StoryKey | null };

// Names here must not match any student's name. Each story must have only one fair reading, because
// misreading one costs a Checker 20 points.
const CONTROL_STORIES: Record<Op, string[]> = {
  "+": [
    "Nadia poured X of a liter of juice into a jug, then added another Y of a liter. How much juice is in the jug now?",
    "Leo walked X of a mile to the library and then Y of a mile to the park. How far did he walk altogether?",
    "A recipe uses X of a cup of oats and Y of a cup of flour. How many cups of dry ingredients is that in total?",
  ],
  "-": [
    "Marcus had X of a yard of ribbon. He used Y of a yard to wrap a gift. How much ribbon is left?",
    "A tank held X of a gallon of water. Watering the plants used Y of a gallon. How many gallons are left in the tank?",
    "Nina lives X of a mile from school. She has already walked Y of a mile. How much farther does she have to go?",
  ],
  "*": [
    "A garden covers X of a yard. Roses fill Y of the garden. What fraction of the yard is covered by roses?",
    "Omar had X of a pizza left. He gave Y of what was left to Ella. What fraction of the whole pizza did Ella get?",
    "A trail is X of a mile long. Ella ran Y of the trail. How far did she run, in miles?",
  ],
};

/** Contracts use the job seed and their number, never an ID, so a run can be repeated exactly. */
export function randomFor(hub: Hub, job: Job, contract: Contract): Random {
  return seededRandom(job.classSeed * 1000 + contractNumber(hub, contract));
}

/** Any operation, not only the class's. Otherwise answering "+" every time would pass. */
function makeControl(random: Random, used: Question[]): { story: string; sum: Question } {
  const op = shuffle<Op>(["+", "-", "*"], random)[0];
  const sum = generateQuestions(op, used.length + 1, random).find(
    (q) => !used.some((other) => sameSum(q, other)),
  );
  if (!sum) throw new Error("Could not make a control story");
  const story = shuffle(CONTROL_STORIES[op], random)[0]
    .replace("X", `${sum.a}/${sum.b}`)
    .replace("Y", `${sum.c}/${sum.d}`);
  return { story, sum };
}

/** Numbers the stories after shuffling, so neither ID nor order says where one came from. */
function storyWork(
  stories: { questionId: string | null; story: string; sum: Question }[],
  random: Random,
): ContractInput {
  const key: StoryKey = {};
  const shown = shuffle(stories, random).map(({ questionId, story, sum: { id: _, ...sum } }, index) => {
    const storyId = `story-${index + 1}`;
    key[storyId] = { questionId, sum };
    return { storyId, story: plainStory(story) };
  });
  return { work: { stories: shown }, key };
}

/** The Writer's work waiting for a Checker, if there is any. */
export const pendingPractice = (hub: Hub, jobId: string): Contract | undefined =>
  contractsOfJob(hub, jobId).find((c) => c.skill === "write_practice" && c.status === "SUBMITTED");

export const practiceOf = (contract: Contract) =>
  (contract.output as { questions: PracticeQuestion[] }).questions;

export function passedDiagnosis(hub: Hub, jobId: string): Diagnosis {
  const lead = contractsOfJob(hub, jobId).find((c) => c.skill === "diagnose" && c.status === "PASSED");
  if (!lead) throw new Error("This job has no passed diagnosis");
  return lead.output as Diagnosis;
}

/** Builds what a worker receives when it accepts. The requester has no say in it. */
export function buildWork(hub: Hub, contract: Contract, disputed: string[]): ContractInput {
  const job = getJob(hub, contract.jobId);
  if (job.task) return { work: buildTaskWork(hub, job), key: null };
  const { op, questions } = loadClass(hub, job);
  if (contract.skill === "diagnose") {
    return {
      work: { task: "Find the faulty rule behind the wrong answers", op },
      key: null,
    };
  }
  if (contract.skill === "write_practice") {
    const { rule, explanation } = passedDiagnosis(hub, job.id);
    return {
      work: { op, rule, explanation, quiz: visibleQuestions(questions) },
      key: null,
    };
  }
  const writer = pendingPractice(hub, job.id);
  if (!writer) throw new Error("There is no practice to check");
  const random = randomFor(hub, job, contract);
  const written = practiceOf(writer);
  const toStory = (q: PracticeQuestion) => ({
    questionId: q.id,
    story: q.story,
    sum: { id: q.id, a: q.a, b: q.b, op: q.op, c: q.c, d: q.d },
  });
  // A second Checker, hired by the hub, reads only what is disputed.
  if (contract.requesterId === HUB) {
    return storyWork(written.filter((q) => disputed.includes(q.id)).map(toStory), random);
  }
  // Also avoid the hidden quiz sums, which no agent may see.
  const control = makeControl(random, [...written, ...hiddenQuestions(questions)]);
  return storyWork([...written.map(toStory), { questionId: null, ...control }], random);
}
