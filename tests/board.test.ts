import { rmSync } from "node:fs";
import { afterAll, beforeEach, expect, test } from "vitest";
import { loadKeys } from "@/agents/keys";
import { Llm } from "@/agents/llm";
import { joinTeam } from "@/agents/team";
import { hiddenQuestions, makeClassroom } from "@/core/classroom";
import { lensOf } from "@/hub/lens";
import { CAST, openNetwork } from "@/hub/seed";
import { boardView } from "@/hub/view-board";
import { PausedLlm, pinClasses } from "@/server/run";
import { type StressName, stressTest } from "@/server/stress";
import type { Visitor } from "@/server/visitor";
import { tempFolder } from "./fake-ai";
import { Network } from "./helpers";

test("the lens shows an agent exactly what the hub sent it, and never a hidden question or a name", () => {
  const net = new Network();
  const { Ada, Quill, Proof, Tally } = net.bots;
  const { jobId, contractId } = net.post();
  const { questions, students } = makeClassroom(1, "addBoth");
  const see = (bot: typeof Ada) => lensOf(net.hub, jobId, bot.id);
  expect(see(Ada)).toMatchObject({ kind: "nothing" }); // Only an offer so far.
  Ada.ok("ACCEPT", { contractId });
  const sent = Ada.ok("GET_DATA", { contractId });
  expect(see(Ada)).toMatchObject({ kind: "diagnoser", working: true, data: sent });
  Ada.ok("SUBMIT", {
    contractId,
    output: { rule: { top: "a + c", bottom: "b + d" }, explanation: "Adds both." },
  });
  const written = net.written(contractId, Quill);
  const { work } = net.hire(contractId, "check_practice", Proof);
  expect(see(Quill)).toMatchObject({ kind: "writer", rule: { top: "a + c", bottom: "b + d" } });
  expect(see(Proof)).toMatchObject({ kind: "checker", ...work });
  expect(see(Tally)).toMatchObject({ kind: "nothing" });
  expect(JSON.stringify(see(Proof))).not.toMatch(/answerIndex|options|questionId/);
  expect(written.questions).toHaveLength(6);
  for (const bot of [Ada, Quill, Proof, Tally]) {
    const text = JSON.stringify(see(bot));
    for (const { realName } of students) expect(text).not.toContain(realName);
    for (const { a, b, op, c, d } of hiddenQuestions(questions))
      expect(text).not.toContain(JSON.stringify({ a, b, op, c, d }).slice(1, -1));
  }
});

let visitor: Visitor;
const until = async (check: () => boolean) => {
  for (let i = 0; i < 400 && !check(); i++) await new Promise((resolve) => setTimeout(resolve, 5));
  expect(check()).toBe(true);
};
beforeEach(async () => {
  const hub = openNetwork(":memory:");
  const names = CAST.map((member) => member.displayName);
  const team = await joinTeam({
    hub,
    keys: loadKeys("board", names, tempFolder()),
    llm: new Llm({ mode: "replay" }),
  });
  visitor = { id: "board-test", hub, team, run: null, lab: null, queue: [], problems: new Map() };
});

test.each([
  ["lookalike", "BLOCKED", "NAME_TOO_SIMILAR"],
  ["forged", "BLOCKED", "BAD_SIGNATURE"],
  ["peek", "DENIED", "NOT_PERMITTED"],
] as [StressName, string, string][])("the %s stress test is stamped %s", async (name, stamp, code) => {
  expect(await stressTest(visitor, name)).toMatchObject({ stamp, code });
  expect(boardView(visitor.hub).agents.map((agent) => [agent.name, agent.trust])).toEqual(
    CAST.map((member) => [member.displayName, 50]),
  );
});

test("Hunch gets one trial, fails it, sees less, and is passed over on the next class", async () => {
  const quick = () => new PausedLlm(1);
  const idle = () => !visitor.run?.active && visitor.queue?.length === 0;
  pinClasses(visitor, [1], quick());
  await until(idle);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await stressTest(visitor, "guesser");
  pinClasses(visitor, [4, 5], quick());
  await until(idle);
  const { cards, agents } = boardView(visitor.hub);
  expect(cards.map((card) => card.status)).toEqual(["ready", "failed", "ready"]);
  const hunch = agents.find((agent) => agent.name === "Hunch");
  expect(hunch?.trust).toBe(30);
  expect(cards[2].hires[0].name).toBe("Ada");
  expect(cards[2].passedOver).toContainEqual({
    displayName: "Hunch",
    reasonCode: "LOW_TRUST",
    skill: "diagnose",
  });
  expect(lensOf(visitor.hub, cards[1].id, hunch?.id ?? "")).toMatchObject({ data: { tier: "totals" } });
});

test("pausing whoever is working lets a reserve finish, and costs no trust", async () => {
  await expect(stressTest(visitor, "pause")).rejects.toMatchObject({ status: 409 });
  pinClasses(visitor, [1], new PausedLlm(150));
  await until(() =>
    boardView(visitor.hub).cards[0]?.hires.some((h) => h.name === "Quill" && h.status === "ACCEPTED"),
  );
  expect(await stressTest(visitor, "pause")).toMatchObject({ stamp: "PAUSED" });
  await until(() => !visitor.run?.active);
  const [card] = boardView(visitor.hub).cards;
  expect(card.status).toBe("ready");
  expect(card.hires.map((hire) => hire.name)).toEqual(["Ada", "Quill", "Inkwell", "Proof"]);
  expect(boardView(visitor.hub).agents.find((agent) => agent.name === "Quill")?.trust).toBe(50);
});

// Hunch's key is saved beside the visitors' keys, so this test clears up its own file.
afterAll(() => rmSync("data/keys/board-test.json", { force: true }));
