import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { type ClassChoice, RECORDED_CLASSES } from "@/agents/team";
import { fakeModel, perfect, runTeam, tempFolder } from "./fake-ai";
import { MINUTE } from "./helpers";

const CLASS: ClassChoice = { classSeed: 1, ruleName: "addBoth" };
const wrongRule = { working: "", candidates: [{ top: "2 * a", bottom: "b + 1", explanation: "No" }] };
const outcome = ({ work }: { work: { worker: string; status: string; reasonCode: string | null }[] }) =>
  work.map(({ worker, status, reasonCode }) => `${worker} ${status} ${reasonCode}`);

test.each(RECORDED_CLASSES)("three agents finish a job for $ruleName", async (choice) => {
  const { model } = fakeModel(perfect(choice));
  const team = await runTeam(choice, { model });
  const result = await team.run();
  expect(result.status).toBe("ready");
  expect(outcome(result)).toEqual([
    "Ada PASSED WORK_PASSED",
    "Quill PASSED WORK_PASSED",
    "Proof PASSED WORK_PASSED",
  ]);
  expect(result.work.map((w) => w.trust)).toEqual([54, 54, 54]);
  expect(team.llm.calls).toBe(3);
});

test("a rule that does not fit is scored, sent back and replaced", async () => {
  const good = perfect(CLASS);
  const { model, asked } = fakeModel({
    ...good,
    diagnoser: (q) => (q.data.attempt === 1 ? wrongRule : good.diagnoser(q)),
  });
  expect((await (await runTeam(CLASS, { model })).run()).status).toBe("ready");
  const [first, second] = asked;
  expect(first.data.fix).toBeNull();
  expect(second.data.fix[0]).toMatchObject({
    top: "2 * a",
    explained: expect.stringContaining("wrong answers"),
  });
});

test("when two rules tie, the one that works on more questions is handed in", async () => {
  // On class 4 these explain the same visible answers, but only one survives the hidden ones.
  const choice = RECORDED_CLASSES[3];
  const both = ["a - c", "abs(a - c)"].map((top) => ({ top, bottom: "abs(b - d)", explanation: "x" }));
  const { model } = fakeModel({ ...perfect(choice), diagnoser: () => ({ working: "", candidates: both }) });
  const result = await (await runTeam(choice, { model })).run();
  expect(result.work[0].output).toMatchObject({ rule: { top: "abs(a - c)" } });
  expect(result.status).toBe("ready");
});

test("with no good rule after three tries, the Diagnoser says so and loses nothing", async () => {
  const { model } = fakeModel({ ...perfect(CLASS), diagnoser: () => wrongRule });
  const team = await runTeam(CLASS, { model });
  const result = await team.run();
  expect(team.llm.calls).toBe(3);
  expect(result.status).toBe("cancelled");
  expect(result.work[0]).toMatchObject({ reasonCode: "NO_RULE_FOUND", trust: 50 });
});

test("a formula outside the grammar is never handed in", async () => {
  const bad = { working: "", candidates: [{ top: "process.exit()", bottom: "b", explanation: "x" }] };
  const { model } = fakeModel({ ...perfect(CLASS), diagnoser: () => bad });
  const result = await (await runTeam(CLASS, { model })).run();
  expect(result.work[0]).toMatchObject({ status: "CANCELLED", output: null });
});

test("a Writer that cannot pass its own checks declines, and the next Writer is hired", async () => {
  const good = perfect(CLASS);
  const { model, asked } = fakeModel({
    ...good,
    writer: (q) => {
      const set = good.writer(q) as { questions: { answerIndex: number }[] };
      if (q.data.agent === "Quill") set.questions[1].answerIndex = 2;
      return set;
    },
  });
  // Recorded and replayed as well, because both Writers are asked about the same rule and quiz.
  const folder = tempFolder();
  const live = await (await runTeam(CLASS, { model, mode: "record", folder })).run();
  expect(outcome(live)).toEqual([
    "Ada PASSED WORK_PASSED",
    "Quill CANCELLED CANNOT_MEET_CHECKS",
    "Inkwell PASSED WORK_PASSED",
    "Proof PASSED WORK_PASSED",
  ]);
  expect(live.work[1].trust).toBe(50);
  const retry = asked.filter((q) => q.role === "writer")[1];
  expect(retry.data.fix.questions).toEqual([
    expect.objectContaining({ question: 2, problems: ["WRONG_ANSWER"], rightAnswer: expect.any(String) }),
  ]);
  expect(await (await runTeam(CLASS, { mode: "replay", folder })).run()).toEqual(live);
});

test("a reply that cannot be read counts as a try, and replays the same way", async () => {
  const good = perfect(CLASS);
  const { model } = fakeModel({
    ...good,
    checker: (q) => (q.data.attempt === 1 ? "Sorry, I cannot do that" : good.checker(q)),
  });
  const folder = tempFolder();
  const live = await (await runTeam(CLASS, { model, mode: "record", folder })).run();
  expect(live.status).toBe("ready");
  expect(readdirSync(folder)).toHaveLength(4);
  expect(await (await runTeam(CLASS, { mode: "replay", folder })).run()).toEqual(live);
});

test("a missing saved response is a clear error, never made-up output", async () => {
  const folder = tempFolder();
  const { model } = fakeModel(perfect(CLASS));
  await (await runTeam(CLASS, { model, mode: "record", folder })).run();
  for (const file of readdirSync(folder)) rmSync(join(folder, file));
  const team = await runTeam(CLASS, { mode: "replay", folder });
  await expect(team.run()).rejects.toThrow(/No saved AI response for the diagnoser[\s\S]*npm run record/);
  expect(team.said.at(-1)).toBe("Ada: Declined: CANNOT_MEET_CHECKS");
});

test("with under a minute left an agent stops asking and declines", async () => {
  const { model } = fakeModel({
    ...perfect(CLASS),
    diagnoser: () => {
      team.clock.time += 4 * MINUTE + 1000;
      return wrongRule;
    },
  });
  const team = await runTeam(CLASS, { model });
  const result = await team.run();
  expect(team.llm.calls).toBe(1);
  expect(result.work[0]).toMatchObject({ reasonCode: "CANNOT_MEET_CHECKS", trust: 50 });
});

test("a stop in the middle of an AI call ends the job at once", async () => {
  const stop = new AbortController();
  const { model } = fakeModel({
    ...perfect(CLASS),
    writer: () => {
      stop.abort(new Error("Stopped by a person"));
      return new Promise(() => {}); // This model never answers.
    },
  });
  const team = await runTeam(CLASS, { model, signal: stop.signal });
  await expect(team.run()).rejects.toThrow("Stopped by a person");
});
