import { expect, test } from "vitest";
import { hiddenQuestions, makeClassroom } from "@/core/classroom";
import { type Question, RULE_NAMES, sameSum } from "@/core/questions";
import type { ContractInput } from "@/hub/work";
import { goodPractice, Network, readAll } from "./helpers";

/** Visits every object inside a reply. */
function walk(value: unknown, visit: (item: Record<string, unknown>) => void): void {
  if (typeof value !== "object" || value === null) return;
  if (!Array.isArray(value)) visit(value as Record<string, unknown>);
  for (const inner of Object.values(value)) walk(inner, visit);
}

test.each(
  RULE_NAMES,
)("%s: no reply to any agent holds a hidden question, a real name or the seed", (ruleName) => {
  for (const seed of [11, 12, 13]) {
    const net = new Network();
    const { Ada, Quill, Proof, Tally } = net.bots;
    const classroom = makeClassroom(seed, ruleName);
    const hidden = hiddenQuestions(classroom.questions);
    const { contractId } = net.diagnosed(ruleName, seed);
    Ada.ok("DISCOVER", { contractId, skill: "write_practice" });
    // This script is allowed to know the hidden sums, so it can avoid writing one by chance.
    const { contractId: writing, work: task } = net.hire(contractId, "write_practice", Quill);
    Quill.ok("SUBMIT", {
      contractId: writing,
      output: { questions: goodPractice(task.op, task.rule, [...task.quiz, ...hidden]) },
    });
    const { contractId: checking, work } = net.hire(contractId, "check_practice", Proof);
    // Unclear about one Writer's story, so the second Checker is used too.
    const wrong = work.stories.find((s: { story: string }) => s.story.includes("Mia")).storyId;
    const { readings } = readAll(work.stories);
    const output = { readings: readings.map((r) => (r.storyId === wrong ? { ...r, sum: null } : r)) };
    Proof.ok("SUBMIT", { contractId: checking, output });
    const row = net.hub.db.$client.prepare("select id from contracts where workerId = ?").get(Tally.id) as {
      id: string;
    };
    const second = Tally.ok("ACCEPT", { contractId: row.id });
    Tally.ok("SUBMIT", { contractId: row.id, output: readAll(second.work.stories) });

    const replies = Object.values(net.bots).flatMap((bot) => bot.replies);
    const text = JSON.stringify(replies);
    expect(replies.length).toBeGreaterThan(15);
    for (const { id } of hidden) expect(text).not.toContain(`"${id}"`);
    for (const { a, b, c, d } of hidden) {
      expect(text).not.toMatch(new RegExp(`\\b${a}/${b}\\b[^"]*\\b${c}/${d}\\b`));
      expect(text).not.toMatch(new RegExp(`\\b${c}/${d}\\b[^"]*\\b${a}/${b}\\b`));
    }
    walk(replies, (item) => {
      if ("op" in item && "a" in item) expect(hidden.some((q) => sameSum(q, item as Question))).toBe(false);
      expect(Object.keys(item)).not.toContain("classSeed");
      expect(Object.keys(item)).not.toContain("ruleName");
      // The teacher's doubts about a rule are built from hidden answers, so agents must not see them.
      for (const key of ["rival", "tieBreaker", "leftovers"]) expect(Object.keys(item)).not.toContain(key);
    });
    for (const { realName } of classroom.students) {
      expect(text).not.toContain(realName);
      for (const part of realName.split(" ")) expect(text).not.toMatch(new RegExp(`\\b${part}\\b`));
    }
  }
});

test("student labels are shuffled differently for each contract, and repeat for the same class", () => {
  const rows = (net: Network, seed: number) => {
    const { contractId } = net.post("addBoth", seed);
    net.bots.Ada.ok("ACCEPT", { contractId });
    return net.bots.Ada.ok("GET_DATA", { contractId }).rows;
  };
  const net = new Network();
  const first = rows(net, 1);
  expect(first).toHaveLength(30);
  expect(first[6].label).toBe("Student 07");
  expect(rows(new Network(), 1)).toEqual(first);
  const stored = makeClassroom(1, "addBoth").students.map((s) => s.answers.q1);
  expect(first.map((r: { answers: { q1: unknown } }) => r.answers.q1)).not.toEqual(stored);
});

test("nothing in the Checker's work says which story is the control", () => {
  const net = new Network();
  const places = new Map<string, number>();
  const operations = new Set<string>();
  for (let seed = 1; seed <= 60; seed++) {
    const { contractId } = net.diagnosed("addBoth", seed);
    net.written(contractId, net.bots.Quill, (questions) => {
      // A Writer who uses special characters must not make the control stand out.
      questions[0].story = questions[0].story.replace("1/2", "½").replace("1/4", "¼");
    });
    const { contractId: id, work } = net.hire(contractId, "check_practice", net.bots.Proof);
    expect(Object.keys(work)).toEqual(["stories"]);
    expect(work.stories.map((s: { storyId: string }) => s.storyId)).toEqual(
      [1, 2, 3, 4, 5, 6, 7].map((n) => `story-${n}`),
    );
    for (const story of work.stories) {
      expect(Object.keys(story)).toEqual(["storyId", "story"]);
      expect(story.story).toBe(story.story.trim());
      expect(story.story.match(/\d+\/\d+/g)).toHaveLength(2);
      expect(story.story).not.toMatch(/[½¼⁄XY]/);
      expect(story.story.length).toBeLessThanOrEqual(600);
    }
    const { key } = net.contract(id)?.input as ContractInput;
    const [place, control] = Object.entries(key ?? {}).find(([, value]) => value.questionId === null) ?? [];
    places.set(place ?? "", (places.get(place ?? "") ?? 0) + 1);
    operations.add(control?.sum.op ?? "");
    expect(net.contract(id)?.reasonCode).toBeNull();
  }
  expect(places.size).toBe(7);
  expect(Math.max(...places.values())).toBeLessThan(20); // About 9 each if it is fair.
  expect(operations).toEqual(new Set(["+", "-", "*"]));
  expect(JSON.stringify(net.bots.Proof.replies)).not.toMatch(/control|questionId|"key"/i);
});
