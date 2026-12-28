import { setTimeout as sleep } from "node:timers/promises";
import { MockLanguageModelV4 } from "ai/test";
import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { loadKeys } from "@/agents/keys";
import { Llm } from "@/agents/llm";
import { joinTeam } from "@/agents/team";
import { TASK_SKILLS, type TaskSkill } from "@/core/schemas";
import { ownPhoto } from "@/core/studio/own-photo";
import {
  applyEdit,
  checkEdit,
  checkSecondPhoto,
  type Edit,
  measureLight,
  photoBrief,
} from "@/core/studio/photo";
import { checkLongerWords, checkPoster, type Look, posterBrief } from "@/core/studio/poster";
import { englishLesson, predictEnglish } from "@/core/subjects/english";
import { judgeLesson } from "@/core/subjects/lesson";
import { mathsAnswer, mathsLesson, mathsSeed, predictMaths } from "@/core/subjects/maths";
import { MATHS_TOPICS } from "@/core/subjects/maths-topics";
import { predictScience, scienceLesson } from "@/core/subjects/science";
import { contracts, events, jobs, trustEvents } from "@/hub/db";
import { CAST, openNetwork } from "@/hub/seed";
import { buildTaskWork, pickTaste } from "@/hub/tasks";
import { teacherView } from "@/hub/view";
import { activityView } from "@/hub/view-activity";
import { boardView } from "@/hub/view-board";
import { networkView } from "@/hub/view-network";
import { tasksView } from "@/hub/view-tasks";
import { stopEverything } from "@/server/run";
import { askForTask } from "@/server/tasks";
import type { Visitor } from "@/server/visitor";
import { tempFolder } from "./fake-ai";

const seeds = Array.from({ length: 60 }, (_, i) => 1000 + i * 37);
const text = (part: Look["texts"][number]["part"], y: number, h: number, size: number, colour: string) => ({
  ...{ part, x: 40, y, w: 520, h, size, colour, align: "left" as const },
});
const look = (background: string, colour: string): Look => ({
  background,
  shapes: [{ x: 0, y: 760, w: 600, h: 40, fill: colour, oval: false }],
  texts: [
    text("title", 40, 240, 60, colour),
    text("when", 300, 100, 34, colour),
    text("where", 420, 100, 34, colour),
    text("call", 540, 100, 34, colour),
  ],
});
const good = { looks: [look("#FFFFFF", "#14213D"), look("#14213D", "#FFFFFF")] };

/** An edit found by trying crops, as a careful person would. */
function goodEdit(seed: number): Edit {
  const { photo, second, ratio } = photoBrief(seed);
  const s = photo.subject;
  for (let k = 5; k < 60; k++) {
    const [w, h] = [ratio[0] * k, ratio[1] * k];
    if (w < s.w + 8 || h < s.h + 8 || w > photo.width || h > photo.height) continue;
    const x = Math.max(0, Math.min(photo.width - w, Math.round(s.x + s.w / 2 - w / 2)));
    const y = Math.max(0, Math.min(photo.height - h, Math.round(s.y + s.h / 2 - h / 2)));
    for (const contrast of [1, 1.4]) {
      const { mean } = measureLight(applyEdit(photo, { crop: { x, y, w, h }, brightness: 0, contrast }));
      const edit = { crop: { x, y, w, h }, brightness: 130 - mean, contrast };
      if (!checkEdit(photo, ratio, edit).length && !checkSecondPhoto(second, edit).length) return edit;
    }
  }
  throw new Error(`No edit works for ${seed}`);
}

test("a good poster passes, and each fault is caught by its own check", () => {
  const { shown, hidden } = posterBrief(1000);
  const codes = (change: (first: Look) => void) => {
    const looks = structuredClone(good.looks);
    change(looks[0]);
    return checkPoster(looks, shown).map((p) => p.code);
  };
  expect(checkPoster(good.looks, shown)).toEqual([]);
  expect(checkLongerWords(good.looks, hidden)).toEqual([]);
  expect(codes((l) => Object.assign(l.texts[1], { colour: "#EEEEEE" }))).toContain("LOW_CONTRAST");
  expect(codes((l) => Object.assign(l.texts[1], { y: 60 }))).toContain("TEXT_OVERLAPS");
  expect(codes((l) => Object.assign(l.texts[1], { x: 60 }))).toContain("NOT_ALIGNED");
  expect(codes((l) => Object.assign(l.texts[1], { size: 12 }))).toContain("TEXT_TOO_SMALL");
  expect(codes((l) => void l.texts.pop())).toContain("MISSING_PART");
  expect(codes((l) => Object.assign(l, { background: "#14213E" }))).toContain("SAME_LOOK");
  // A dark oval behind dark text is caught, even though the page is white.
  const oval = { x: 40, y: 300, w: 300, h: 100, fill: "#14213D", oval: true };
  expect(codes((l) => void l.shapes.push(oval))).toContain("LOW_CONTRAST");
});

test("a poster that only fits the words it was shown fails on longer ones", () => {
  const { shown, hidden } = posterBrief(1000);
  const looks = structuredClone(good.looks);
  // Room for one line of the title and no more.
  for (const { texts } of looks) texts[0].h = 73;
  expect(checkPoster(looks, shown)).toEqual([]);
  expect(checkLongerWords(looks, hidden).length).toBeGreaterThan(0);
});

test("every photo can be edited well, and leaving it alone never passes", () => {
  for (const seed of seeds) {
    const { photo, ratio } = photoBrief(seed);
    expect(goodEdit(seed)).toBeTruthy();
    const crop = { x: 0, y: 0, w: photo.width, h: photo.height };
    expect(checkEdit(photo, ratio, { crop, brightness: 0, contrast: 1 })).not.toEqual([]);
  }
});

test("the real mistake passes the hidden test, and no other mistake does", () => {
  for (const seed of seeds) {
    const science = scienceLesson(seed);
    for (const rule of [...science.about.mistakes, science.about.right])
      expect(judgeLesson(science, predictScience(rule)).verdict === "PASSED").toBe(rule === science.mistake);
    const english = englishLesson(seed);
    expect(english.items).toHaveLength(12);
    for (const rule of english.about.mistakes)
      expect(judgeLesson(english, predictEnglish(rule)).verdict === "PASSED").toBe(rule === english.mistake);
  }
});

test.each(
  MATHS_TOPICS.map((topic, index) => ({ ...topic, index })),
)("$level $name: 16 clear questions, and only the real mistake passes", ({
  index,
  ask,
  numbers,
  right,
  mistakes,
}) => {
  // Every letter in the question has numbers, and the other way round.
  expect([...new Set(ask.match(/\{[abcd]\}/g))].sort()).toEqual(Object.keys(numbers).map((n) => `{${n}}`));
  for (let i = 0; i < 25; i++) {
    const lesson = mathsLesson(mathsSeed(index, 1000 + i * 91));
    expect(lesson.items.length + lesson.spare.length).toBe(16);
    for (const rule of [right, ...mistakes])
      expect(judgeLesson(lesson, predictMaths(rule)).verdict === "PASSED").toBe(rule === lesson.mistake);
  }
});

test("maths answers can be negative, are in lowest terms, and never divide by zero", () => {
  const at = { a: 2, b: 6, c: 4, d: 0 };
  expect(mathsAnswer({ top: "0 - b", bottom: "c" }, at)).toBe("-3/2");
  expect(mathsAnswer({ top: "b", bottom: "0 - a" }, at)).toBe("-3");
  expect(mathsAnswer({ top: "b - b", bottom: "0 - a" }, at)).toBe("0");
  expect(mathsAnswer({ top: "b", bottom: "d" }, at)).toBeNull();
});

/** A model that answers each kind of task from its seed, or whatever `replies` says. */
function model(hub: Visitor["hub"], replies: Partial<Record<TaskSkill, () => unknown>> = {}) {
  const asked: string[] = [];
  const reply = (): unknown => {
    const job = hub.db.select().from(jobs).where(eq(jobs.status, "open")).get();
    if (!job?.task) throw new Error("No task is open");
    if (replies[job.task]) return replies[job.task]?.();
    if (job.task === "design") return good;
    if (job.task === "edit_image") return { working: "", ...goodEdit(job.classSeed) };
    const make = { maths: mathsLesson, science: scienceLesson, english: englishLesson };
    const { mistake } = make[job.task](job.classSeed);
    const explanation = "They use the wrong step.";
    return job.task !== "english"
      ? { working: "", candidates: [{ ...mistake, explanation }] }
      : { working: "", candidates: [{ rule: mistake, explanation }] };
  };
  const mock = new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      asked.push(JSON.stringify(prompt));
      return {
        content: [{ type: "text", text: JSON.stringify(reply()) }],
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
          outputTokens: { total: 1, text: 1, reasoning: undefined },
        },
        warnings: [],
      };
    },
  });
  return { llm: new Llm({ mode: "live", model: mock, requestsPerMinute: 1e9 }), asked };
}

async function newVisitor(): Promise<Visitor> {
  const hub = openNetwork(":memory:");
  const names = CAST.map((m) => m.displayName);
  const keys = loadKeys("subjects", names, tempFolder());
  const team = await joinTeam({ hub, keys, llm: new Llm({ mode: "replay" }) });
  return { id: "subjects-test", hub, team, run: null, lab: null, problems: new Map() };
}
const finished = async (visitor: Visitor) => {
  for (let i = 0; i < 600 && visitor.run?.active; i++) await sleep(5);
  expect(visitor.run?.active).toBe(false);
};

test.each(TASK_SKILLS)("%s: a specialist joins, is hired, passes and earns trust", async (skill) => {
  const visitor = await newVisitor();
  const { hub } = visitor;
  await askForTask(visitor, skill, model(hub).llm);
  await finished(visitor);
  const [task] = tasksView(hub);
  expect(task).toMatchObject({
    status: "ready",
    result: { kind: skill },
    tries: [{ status: "PASSED", points: 4, trust: 54 }],
  });
  if (task.result.kind !== "design" && task.result.kind !== "edit_image") {
    expect(task.result.students).toBeGreaterThanOrEqual(15);
    expect(task.result.same).toBe(true);
    expect(task.result.practice).toHaveLength(4);
    for (const { right, faulty } of task.result.practice) expect(faulty).not.toBe(right);
  }
  // Maths screens never show a task, and the log can describe it.
  expect(teacherView(hub, null).job).toBeNull();
  expect(boardView(hub).cards).toEqual([]);
  expect(JSON.stringify(activityView(hub))).not.toMatch(/undefined|class 0/);
  expect(networkView(hub)).toHaveLength(7);
});

test("nothing hidden is sent to the agent or to the AI", async () => {
  for (const skill of TASK_SKILLS) {
    const visitor = await newVisitor();
    const { hub } = visitor;
    const { llm, asked } = model(hub);
    await askForTask(visitor, skill, llm);
    await finished(visitor);
    const job = hub.db.select().from(jobs).get();
    if (!job) throw new Error("No job");
    const sent = JSON.stringify(buildTaskWork(hub, job)) + asked.join("");
    if (skill === "design")
      for (const words of Object.values(posterBrief(job.classSeed).hidden)) expect(sent).not.toContain(words);
    if (skill === "edit_image")
      expect(sent).not.toContain(JSON.stringify(photoBrief(job.classSeed).second.light));
    if (skill === "maths")
      for (const { ask } of mathsLesson(job.classSeed).items.slice(8)) expect(sent).not.toContain(ask);
    if (skill === "science")
      for (const { ask } of scienceLesson(job.classSeed).items.slice(8)) expect(sent).not.toContain(ask);
    if (skill === "english")
      for (const { ask } of englishLesson(job.classSeed).items.slice(8)) expect(sent).not.toContain(ask);
    expect(sent).not.toMatch(/"mistakes?":/);
  }
});

test("work that fails the hidden test costs trust, and the network asks the next specialist", async () => {
  const visitor = await newVisitor();
  const { hub, team } = visitor;
  await askForTask(visitor, "english", model(hub, { english: () => ({ working: "", candidates: [] }) }).llm);
  await finished(visitor);
  // Neither found a rule, so both declined and nobody was blamed.
  expect(tasksView(hub)[0]).toMatchObject({
    status: "cancelled",
    tries: [{ points: null }, { points: null }],
  });

  const [first] = [...team.members.values()].filter((m) => m.name === "Gloss");
  first.script = async (contractId) => {
    await first.client.send("ACCEPT", { contractId });
    const output = { rule: [{ ending: "", drop: 0, add: "zz" }], explanation: "A guess." };
    await first.client.send("SUBMIT", { contractId, output });
  };
  await askForTask(visitor, "english", model(hub).llm);
  await finished(visitor);
  expect(tasksView(hub)[0]).toMatchObject({
    status: "ready",
    tries: [
      { name: "Gloss", status: "FAILED", points: -20, trust: 30 },
      { name: "Comma", status: "PASSED", points: 4 },
    ],
  });
});

test("a person's own photo: the agent gets squares of light, and nobody's trust changes", async () => {
  const visitor = await newVisitor();
  const { hub } = visitor;
  const light = Array.from({ length: 96 }, () => 60);
  const photo = ownPhoto({ across: 12, down: 8, light }, { x: 0.4, y: 0.3, w: 0.2, h: 0.3 }, [1, 1]);
  const edit = { crop: { x: 35, y: 15, w: 50, h: 50 }, brightness: 70, contrast: 1 };
  const { llm, asked } = model(hub, { edit_image: () => ({ working: "", ...edit }) });
  await askForTask(visitor, "edit_image", llm, { photo });
  await finished(visitor);
  expect(tasksView(hub)[0]).toMatchObject({
    status: "ready",
    result: { own: photo, edit, light: { before: 60, after: 130, second: null } },
    tries: [{ status: "PASSED", points: 0, trust: 50 }],
  });
  expect(asked).toHaveLength(1);
  // Bad work on it costs nothing either, so a person cannot use a photo to lower an agent's trust.
  const editors = [...visitor.team.members.values()].filter((m) => ["Lumen", "Shutter"].includes(m.name));
  for (const agent of editors)
    agent.script = async (contractId) => {
      await agent.client.send("ACCEPT", { contractId });
      await agent.client.send("SUBMIT", { contractId, output: { ...edit, brightness: 0 } });
    };
  await askForTask(visitor, "edit_image", llm, { photo });
  await finished(visitor);
  expect(tasksView(hub)[0]).toMatchObject({
    status: "failed",
    tries: [
      { status: "FAILED", points: 0 },
      { status: "FAILED", points: 0 },
    ],
  });
});

test("a pick changes no trust, is told to the next designer, and needs a finished poster", async () => {
  const visitor = await newVisitor();
  const { hub } = visitor;
  const { llm, asked } = model(hub);
  await askForTask(visitor, "design", llm);
  await finished(visitor);
  const [{ id }] = tasksView(hub);
  const before = hub.db.select().from(trustEvents).all();
  pickTaste(hub, id, 1);
  expect(hub.db.select().from(trustEvents).all()).toEqual(before);
  expect(tasksView(hub)[0].result).toMatchObject({ picked: 1 });
  expect(() => pickTaste(hub, id, 5)).toThrow("no finished poster");
  await askForTask(visitor, "design", llm);
  await finished(visitor);
  expect(asked[0]).not.toContain("dark background\\");
  expect(asked.at(-1)).toContain("dark background");
});

test("Stop everything ends a task, and an AI that is down leaves no open offer", async () => {
  const visitor = await newVisitor();
  const { hub } = visitor;
  await askForTask(visitor, "science", new Llm({ mode: "live" }));
  await finished(visitor);
  expect(tasksView(hub)[0].status).toBe("cancelled");
  expect(visitor.problems?.size).toBe(1);
  expect(hub.db.select().from(contracts).where(eq(contracts.status, "OFFERED")).all()).toEqual([]);

  const slow = new Llm({
    mode: "live",
    model: new MockLanguageModelV4({ doGenerate: () => new Promise(() => {}) }),
  });
  await askForTask(visitor, "design", slow);
  stopEverything(visitor, "Stopped by the teacher");
  await finished(visitor);
  expect(tasksView(hub)[0].status).toBe("stopped");
  await expect(askForTask(visitor, "design", slow)).rejects.toThrow("stopped");
  expect(hub.db.select().from(events).all().length).toBeGreaterThan(0);
});
