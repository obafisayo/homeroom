import { setTimeout as sleep } from "node:timers/promises";
import { expect, test } from "vitest";
import { loadKeys } from "@/agents/keys";
import { Llm } from "@/agents/llm";
import { joinTeam } from "@/agents/team";
import { makeClassroom } from "@/core/classroom";
import { needsPractice } from "@/core/evidence";
import { RULE_NAMES } from "@/core/questions";
import { addNote, approve, resumeAll } from "@/hub/control";
import { students } from "@/hub/db";
import { CAST, openNetwork } from "@/hub/seed";
import { previewClass, teacherView } from "@/hub/view";
import { boardView } from "@/hub/view-board";
import { readJson, respond } from "@/server/http";
import { RateLimit } from "@/server/limits";
import { PausedLlm, pinClasses, startJob, stopEverything } from "@/server/run";
import type { Visitor } from "@/server/visitor";
import { tempFolder } from "./fake-ai";

const NAMES = makeClassroom(1, "addBoth").students.map((s) => s.realName);

async function newVisitor(): Promise<Visitor> {
  const hub = openNetwork(":memory:");
  const keys = loadKeys(
    "test",
    CAST.map((m) => m.displayName),
    tempFolder(),
  );
  return {
    id: "test",
    hub,
    team: await joinTeam({ hub, keys, llm: new Llm({ mode: "replay" }) }),
    run: null,
    lab: null,
  };
}
const until = async (check: () => boolean) => {
  for (let i = 0; i < 400 && !check(); i++) await sleep(5);
  expect(check()).toBe(true);
};
/** Runs a job and keeps every view the screen could have shown on the way. */
async function watch(visitor: Visitor, classNumber: number) {
  const seen: string[] = [];
  startJob(visitor, classNumber, new PausedLlm(20));
  await until(() => {
    seen.push(JSON.stringify(teacherView(visitor.hub, 0)));
    return !visitor.run?.active;
  });
  const { job } = teacherView(visitor.hub, null);
  if (!job) throw new Error("There is no job");
  return { job, seen: [...seen, JSON.stringify(teacherView(visitor.hub, 0))] };
}

test("the state never holds the hidden rule name, who follows it, or a real name before approval", async () => {
  const visitor = await newVisitor();
  const { job, seen } = await watch(visitor, 1);
  expect(seen.length).toBeGreaterThan(5);
  approve(visitor.hub, job.id, "Fine");
  const approved = JSON.stringify(teacherView(visitor.hub, 0));
  for (const text of [...seen, approved, JSON.stringify(previewClass(1, "addBoth"))]) {
    expect(text).not.toMatch(/ruleName|followsRule|realName/);
    for (const name of RULE_NAMES) expect(text).not.toContain(name);
    expect(text).not.toContain('"why":"You'); // The Writer's own feedback.
  }
  for (const text of seen) for (const name of NAMES) expect(text).not.toContain(name);
});

test("the count and the yellow answers come from the rule that passed, and from nothing else", async () => {
  // Class 3's saved diagnosis is a near miss, so the hidden rule would give different marks.
  const visitor = await newVisitor();
  const { job } = await watch(visitor, 3);
  const { questions } = makeClassroom(3, "lcdOnly");
  const rows = visitor.hub.db.select().from(students).all();
  expect(job.mistake?.rule).toEqual({ top: "a + c", bottom: "b * d" });
  const rule = { top: "a + c", bottom: "b * d" };
  expect(job.mistake?.studentCount).toBe(
    rows.filter((r) => needsPractice(rule, questions, r.answers)).length,
  );
  const marked = (kind: string) =>
    job.table.rows
      .flatMap((row) => row.answers.map((a, i) => ({ ...a, q: questions[i] })))
      .filter((a) => a.kind === kind);
  expect(marked("mistake").length).toBeGreaterThan(50);
  for (const { n, d, q } of marked("mistake")) expect(n * q.b * q.d).toBe((q.a + q.c) * d);
  // Answers that follow the real rule but not the passed one stay plain.
  expect(marked("other").some(({ n, d, q }) => n === q.a + q.c && d !== q.b * q.d)).toBe(true);
  // Before a rule has passed there is nothing to mark.
  expect(JSON.stringify(previewClass(3, "lcdOnly"))).not.toContain("mistake");
});

test("each agent's row says who hired it, why, and what happened to its trust", async () => {
  const { job } = await watch(await newVisitor(), 1);
  const rows = job.team.map((t) => [t.name, t.owner, t.hiredBy, t.why, t.trust]);
  const up = { before: 50, after: 54, capped: null };
  expect(rows).toEqual([
    ["Ada", "Maple Grove School", null, "the only agent with this skill", up],
    ["Quill", "Riverbend Tutors", "Ada", "joint highest trust, joined first", up],
    ["Proof", "Hilltop Learning", "Ada", "joint highest trust, joined first", up],
  ]);
  expect(job.team[1].excluded).toContainEqual({ displayName: "Proof", reasonCode: "NO_SKILL" });
  expect(job.approval.allowed).toBe(true);
  expect(job.practiceGroup).toBeNull();
});

test("stop interrupts the pause in the middle of a step, and nobody loses trust", async () => {
  const visitor = await newVisitor();
  startJob(visitor, 1, new PausedLlm(60_000));
  await until(() => teacherView(visitor.hub, null).job?.workingNow?.name === "Ada");
  expect(() => startJob(visitor, 2)).toThrow("already running");
  stopEverything(visitor, "Stopped by the teacher");
  await until(() => !visitor.run?.active);
  addNote(visitor.hub, "Wrong class");
  const { job, stopped } = teacherView(visitor.hub, null);
  expect(stopped).toMatchObject({ reason: "Stopped by the teacher", note: "Wrong class" });
  expect(job).toMatchObject({ status: "stopped", workingNow: null, approval: { allowed: false } });
  expect(job?.team[0]).toMatchObject({
    status: "CANCELLED",
    reasonCode: "STOPPED_BY_HUMAN",
    trust: null,
    trustNow: 50,
  });
  expect(visitor.run?.problem).toBeNull();
  expect(() => startJob(visitor, 1)).toThrow("stopped");

  resumeAll(visitor.hub, "Resumed by the teacher");
  expect((await watch(visitor, 1)).job.status).toBe("ready");
});

test("stop works with no job running, and pressing it twice logs it once", async () => {
  const visitor = await newVisitor();
  const count = () => teacherView(visitor.hub, 0).events.length;
  stopEverything(visitor, "Stopped by the teacher");
  const after = count();
  stopEverything(visitor, "Stopped by the teacher");
  expect(count()).toBe(after);
  expect(teacherView(visitor.hub, null).stopped?.note).toBeNull();
});

test("classes work in any order, even when a reserve is trusted more", async () => {
  const visitor = await newVisitor();
  for (const classNumber of [4, 1, 5, 4, 2, 3]) {
    const { job } = await watch(visitor, classNumber);
    expect([classNumber, job.status, visitor.run?.problem]).toEqual([classNumber, "ready", null]);
  }
});

test("limits, big requests and crashes give a short message and no details", async () => {
  let time = 0;
  const limit = new RateLimit(2, 1000, () => time);
  expect([limit.take("x"), limit.take("x"), limit.take("x"), limit.take("y")]).toEqual([
    true,
    true,
    false,
    true,
  ]);
  time = 1000;
  expect(limit.take("x")).toBe(true);

  const post = (body: string, type = "application/json") =>
    respond(() =>
      readJson(new Request("http://x", { method: "POST", body, headers: { "content-type": type } }), 50),
    );
  expect((await post('{"a":1}')).status).toBe(200);
  expect((await post(JSON.stringify("x".repeat(60)))).status).toBe(413);
  expect((await post("{")).status).toBe(400);
  expect((await post("{}", "text/plain")).status).toBe(415);

  const { error } = console;
  console.error = () => {};
  const crash = await respond(() => {
    throw new Error("secret /Users/someone/file.ts");
  });
  console.error = error;
  expect(crash.status).toBe(500);
  expect(await crash.json()).toEqual({ error: "Something went wrong on the server." });
});

test("the teacher is told when another mistake fits the class, and what to ask", async () => {
  const one = (await watch(await newVisitor(), 1)).job.mistake;
  expect(one?.rival).toBeNull();
  expect(one?.leftovers.length).toBe(22);
  const three = (await watch(await newVisitor(), 3)).job.mistake;
  expect(three?.rival?.tieBreaker?.question).toMatchObject({ a: 1, b: 2, c: 1, d: 4 });
  // Which rule passed depends on the recorded answer, so check only that the pair is the known one.
  expect([three?.rule.bottom, three?.rival?.rule.bottom].map((b) => b?.replace(/\s/g, "")).sort()).toEqual([
    "b*d",
    "lcm(b,d)",
  ]);
});

test("pinned classes run one after another, and trust from one counts in the next", async () => {
  const visitor = await newVisitor();
  pinClasses(visitor, [1, 4, 5], new PausedLlm(1));
  expect(visitor.queue?.length).toBe(2);
  await until(() => !visitor.run?.active && visitor.queue?.length === 0);
  const { cards, agents } = boardView(visitor.hub);
  expect(cards.map((card) => [card.classNumber, card.status])).toEqual([
    [1, "ready"],
    [4, "ready"],
    [5, "ready"],
  ]);
  const ada = cards.map((card) => card.hires[0].trust);
  expect(ada).toEqual([
    { before: 50, after: 54, capped: null },
    { before: 54, after: 58, capped: null },
    { before: 58, after: 58, capped: "cap reached, Ms Rivera already gave +8" }, // The requester, here the teacher, can give one agent at most 8.
  ]);
  expect(agents.find((agent) => agent.name === "Ada")?.trust).toBe(58);
  // An earlier card can still be opened.
  expect(teacherView(visitor.hub, null, cards[0].id).job?.classNumber).toBe(1);
  expect(teacherView(visitor.hub, null, "made-up").job?.classNumber).toBe(5);
});

test("stop clears the waiting tasks, so nothing starts by itself after a resume", async () => {
  const visitor = await newVisitor();
  pinClasses(visitor, [1, 2], new PausedLlm(60_000));
  stopEverything(visitor, "Stopped by the teacher");
  await until(() => !visitor.run?.active);
  expect(visitor.queue).toEqual([]);
  expect(() => pinClasses(visitor, [1])).toThrow("stopped");
  resumeAll(visitor.hub, "Resumed by the teacher");
  expect(boardView(visitor.hub).cards.map((card) => card.status)).toEqual(["stopped"]);
  expect(() => pinClasses(visitor, [99])).toThrow("Choose one");
  expect(() => pinClasses(visitor, [1, 1, 1, 1, 1, 1, 1])).toThrow("At most");
});
