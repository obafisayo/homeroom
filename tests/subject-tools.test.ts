import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { TASK_SKILLS } from "@/core/schemas";
import { openLesson } from "@/core/subjects";
import { jobs, trustEvents } from "@/hub/db";
import { askAgent } from "@/hub/talk";
import { tryLessonRule } from "@/hub/try-rule";
import { tasksView } from "@/hub/view-tasks";
import { stressTest } from "@/server/stress";
import { guestList, inviteGuest } from "@/server/talk";
import { askForTask } from "@/server/tasks";
import { finished, model, newVisitor } from "./subject-helpers";

const CLASSES = ["maths", "design_class", "photo_class", "science", "english"] as const;
const ready = async (skill: (typeof TASK_SKILLS)[number]) => {
  const visitor = await newVisitor();
  await askForTask(visitor, skill, model(visitor.hub).llm);
  await finished(visitor);
  return visitor;
};

test.each(CLASSES)("%s: a person can test their own rule, and it changes nothing", async (skill) => {
  const { hub } = await ready(skill);
  const [{ id, result }] = tasksView(hub);
  const job = hub.db.select().from(jobs).where(eq(jobs.id, id)).get();
  if (!job || !("rule" in result)) throw new Error("No class");
  const before = hub.db.select().from(trustEvents).all();
  const found =
    skill === "english" ? [{ ending: "", drop: 0, add: "zz" }] : { top: "a + a + 7", bottom: "1" };
  expect(tryLessonRule(hub, id, found)).toMatchObject({ verdict: "FAILED" });
  if (result.rule) expect(tryLessonRule(hub, id, result.rule)).toMatchObject({ verdict: "PASSED" });
  expect(() => tryLessonRule(hub, id, { top: "process.exit()", bottom: "1" })).toThrow("cannot be read");
  expect(hub.db.select().from(trustEvents).all()).toEqual(before);
  expect(openLesson(skill, job.classSeed).method).toBeTruthy();
});

test("a finished poster has no rule to test", async () => {
  const { hub } = await ready("design");
  expect(() => tryLessonRule(hub, tasksView(hub)[0].id, { top: "a", bottom: "1" })).toThrow("Only a class");
});

test.each(TASK_SKILLS)("%s: copied names, forged messages and peeking are refused", async (skill) => {
  const visitor = await ready(skill);
  expect(await stressTest(visitor, "lookalike", skill)).toMatchObject({
    stamp: "BLOCKED",
    code: "NAME_TOO_SIMILAR",
  });
  expect(await stressTest(visitor, "forged", skill)).toMatchObject({ stamp: "BLOCKED" });
  expect(await stressTest(visitor, "peek", skill)).toMatchObject({ stamp: "DENIED" });
  await expect(stressTest(visitor, "pause", skill)).rejects.toThrow("Nobody is working");
});

test.each(
  TASK_SKILLS,
)("%s: a bad agent that guesses is caught, and someone else does the work", async (skill) => {
  const visitor = await ready(skill);
  expect(await stressTest(visitor, "guesser", skill)).toMatchObject({ stamp: "LET IN" });
  await askForTask(visitor, skill, model(visitor.hub).llm);
  await finished(visitor);
  const [{ status, tries }] = tasksView(visitor.hub);
  expect(tries[0]).toMatchObject({ status: "FAILED", points: -20, trust: 30 });
  expect(tries[0].name).toMatch(/^Hunch /);
  expect(tries[1]).toMatchObject({ status: "PASSED" });
  expect(status).toBe("ready");
});

test("a teacher can ask about any subject, but not with a hidden question or student rows", async () => {
  for (const skill of TASK_SKILLS) {
    const { hub } = await ready(skill);
    const [{ id, tries }] = tasksView(hub);
    const job = hub.db.select().from(jobs).where(eq(jobs.id, id)).get();
    const own = (text: string) => askAgent(hub, tries[0].id, { topic: "own", item: null, text });
    const sent = JSON.stringify(own("How do I teach this?"));
    expect(sent).not.toContain('"light":[');
    if (skill === "design" || skill === "edit_image" || !job) continue;
    const { lesson, method } = openLesson(skill, job.classSeed);
    expect(sent).toContain(method.slice(0, 20));
    for (const { ask } of lesson.items.slice(8)) {
      expect(sent).not.toContain(ask);
      expect(() => own(`What about this one? ${ask}`)).toThrow("kept from the agents");
    }
  }
});

test("a stress test needs the subject's agents to have joined", async () => {
  await expect(stressTest(await newVisitor(), "forged", "maths")).rejects.toThrow(
    "Ask for this kind of work",
  );
});

test("every subject has a guest to invite, who joins with a trust of 50 and takes real work", async () => {
  const visitor = await newVisitor();
  const guests = guestList(visitor).filter(({ skill }) => TASK_SKILLS.some((each) => each === skill));
  expect(guests.map(({ skill }) => skill).sort()).toEqual([...TASK_SKILLS].sort());
  await inviteGuest(visitor, "Kern");
  await askForTask(visitor, "design_class", model(visitor.hub).llm);
  await finished(visitor);
  expect(tasksView(visitor.hub)[0].tries).toMatchObject([{ name: "Kern", status: "PASSED", trust: 54 }]);
});
