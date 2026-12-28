import { APICallError } from "ai";
import { beforeEach, expect, test } from "vitest";
import { loadKeys } from "@/agents/keys";
import { Llm } from "@/agents/llm";
import { diagnoserPrompt } from "@/agents/prompts/diagnoser";
import { joinTeam } from "@/agents/team";
import { hiddenQuestions, makeClassroom } from "@/core/classroom";
import { sameValue } from "@/core/fraction";
import { classFor, HIDDEN_MISTAKES, type SecretMistake } from "@/core/new-class";
import { rightAnswer } from "@/core/questions";
import { CAST, openNetwork } from "@/hub/seed";
import { teacherView } from "@/hub/view";
import { boardView } from "@/hub/view-board";
import { openLive, PatientLlm } from "@/server/live";
import { makeNewClass } from "@/server/new-class";
import { pinNewClass } from "@/server/run";
import type { Visitor } from "@/server/visitor";
import { fakeModel, solver, tempFolder } from "./fake-ai";

const counter =
  (from = 1000) =>
  () =>
    from++;
const names = CAST.map((member) => member.displayName);

test.each(HIDDEN_MISTAKES)("$top over $bottom for $op can be hidden in a class", (mistake) => {
  const made = classFor({ ...mistake, by: "network" }, counter());
  if (!made) throw new Error("No class was found");
  const { questions, students } = makeClassroom(made.classSeed, made.ruleName, made.mistake);
  expect(students).toHaveLength(30);
  expect(questions.every((q) => q.op === mistake.op)).toBe(true);
  const wrong = students.flatMap((s) => questions.filter((q) => !sameValue(s.answers[q.id], rightAnswer(q))));
  expect(wrong.length).toBeGreaterThan(100);
});

test("a rule that is right, or gives no real fraction, cannot be a mistake", () => {
  const hide = (top: string, bottom: string) => classFor({ op: "+", top, bottom, by: "teacher" }, counter());
  expect(hide("a * d + b * c", "b * d")).toBeNull();
  expect(hide("a + c", "b - b")).toBeNull();
  expect(hide("a - a", "b + d")).toBeNull();
  expect(() => makeNewClass({ op: "+", rule: { top: "a * d + b * c", bottom: "b * d" } })).toThrow(
    "cannot be used",
  );
});

test("without a key there is no live AI, and nothing stands in for it", () => {
  expect(openLive({})).toBeNull();
  expect(openLive({ LLM_MODE: "replay", GOOGLE_GENERATIVE_AI_API_KEY: "" })).toBeNull();
  expect(openLive({ LLM_MODE: "replay", GOOGLE_GENERATIVE_AI_API_KEY: "test" })?.mode).toBe("live");
});

test("a busy provider is asked again, and does not use up the agent's tries", async () => {
  let calls = 0;
  const { model } = fakeModel({
    ...solver,
    diagnoser: () => {
      if (++calls < 3)
        throw new APICallError({
          message: "busy",
          url: "",
          requestBodyValues: {},
          statusCode: 503,
          isRetryable: true,
        });
      return { working: "", candidates: [] };
    },
  });
  const llm = new PatientLlm({ mode: "live", model, requestsPerMinute: 1e9 });
  llm.waits = [1, 1, 1];
  const answer = await llm.ask(diagnoserPrompt, { questions: [] }, new AbortController().signal);
  expect(answer.ok).toBe(true);
  expect(calls).toBe(3);
});

test("a provider that stays busy is reported, and the agent does not start the wait again", async () => {
  let calls = 0;
  const { model } = fakeModel({
    ...solver,
    diagnoser: () => {
      calls++;
      const about = { message: "quota", url: "", requestBodyValues: {}, statusCode: 429 };
      throw new APICallError({ ...about, isRetryable: true });
    },
  });
  const llm = new PatientLlm({ mode: "live", model, requestsPerMinute: 1e9 });
  llm.waits = [1, 1];
  const asking = llm.ask(diagnoserPrompt, { questions: [] }, new AbortController().signal);
  await expect(asking).rejects.toMatchObject({ retry: false });
  expect([calls, llm.trouble]).toEqual([3, "HTTP 429"]);
});

let visitor: Visitor;
beforeEach(async () => {
  const hub = openNetwork(":memory:");
  const keys = loadKeys("new-class", names, tempFolder());
  const team = await joinTeam({ hub, keys, llm: new Llm({ mode: "replay" }) });
  visitor = { id: "new-class", hub, team, run: null, lab: null, queue: [], problems: new Map() };
});

/** A fake AI plays all three agents. Its Diagnoser is given the answer to say. */
async function work(mistake: SecretMistake, says: { top: string; bottom: string }) {
  const made = classFor(mistake, counter(2000));
  if (!made) throw new Error("No class was found");
  const { model, asked } = fakeModel({
    ...solver,
    diagnoser: () => ({ working: "", candidates: [{ ...says, explanation: "They use another rule." }] }),
  });
  pinNewClass(visitor, made, new Llm({ mode: "live", model, modelName: "mock", requestsPerMinute: 1e9 }));
  expect(teacherView(visitor.hub, null).job).toMatchObject({ isNew: true, truth: null });
  for (let i = 0; i < 600 && visitor.run?.active; i++) await new Promise((r) => setTimeout(r, 5));
  const { job } = teacherView(visitor.hub, null);
  const trust = Object.fromEntries(boardView(visitor.hub).agents.map((agent) => [agent.name, agent.trust]));
  return { made, asked, job, trust };
}
const hidden = { op: "*", top: "a + c", bottom: "b + d" } as const;

test("three agents work on a class with no saved answers, and trust moves as normal", async () => {
  const { job, trust, made } = await work({ ...hidden, by: "network" }, hidden);
  expect(job).toMatchObject({ status: "ready", classNumber: made.classSeed });
  expect(job?.truth).toMatchObject({ by: "network", same: true });
  expect(trust).toMatchObject({ Ada: 54, Quill: 54, Proof: 54 });
});

test("a mistake the teacher chose changes no trust, whether the work passes or fails", async () => {
  const good = await work({ ...hidden, by: "teacher" }, hidden);
  expect(good.job?.status).toBe("ready");
  expect(good.job?.team[0].trust?.capped).toBe("you chose this mistake");
  expect(Object.values(good.trust).every((points) => points === 50)).toBe(true);
});

test("a wrong idea is not accepted, and the board then shows what was hidden", async () => {
  const { job } = await work({ ...hidden, by: "network" }, { top: "a * d", bottom: "b * c" });
  expect(job?.mistake).toBeNull();
  expect(job?.truth).toMatchObject({ same: false, rule: { top: "a + c", bottom: "b + d" } });
});

test("no agent is told the mistake, who chose it, a hidden question or a name", async () => {
  const { asked, made } = await work({ ...hidden, by: "teacher" }, hidden);
  const { questions, students } = makeClassroom(made.classSeed, made.ruleName, made.mistake);
  const [first] = asked;
  expect(first.role).toBe("diagnoser");
  expect(first.text).not.toMatch(/a \+ c|b \+ d|teacher|mistake|classSeed|ruleName/);
  for (const { text } of asked) {
    for (const { realName } of students) expect(text).not.toContain(realName);
    for (const q of hiddenQuestions(questions))
      expect(text).not.toContain(`${q.a}/${q.b} ${q.op} ${q.c}/${q.d}`);
  }
});
