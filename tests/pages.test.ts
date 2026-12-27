import { setTimeout as sleep } from "node:timers/promises";
import { expect, test } from "vitest";
import { loadKeys } from "@/agents/keys";
import { Llm } from "@/agents/llm";
import { joinTeam } from "@/agents/team";
import { makeClassroom } from "@/core/classroom";
import { approve, resetTrust, resumeAll } from "@/hub/control";
import { agents } from "@/hub/db";
import { CAST, openNetwork } from "@/hub/seed";
import { teacherView } from "@/hub/view";
import { activityView } from "@/hub/view-activity";
import { networkView } from "@/hub/view-network";
import { PausedLlm, pauseAgent, resumeAgent, startJob, stopEverything } from "@/server/run";
import type { Visitor } from "@/server/visitor";
import { tempFolder } from "./fake-ai";
import { Network } from "./helpers";

async function newVisitor(): Promise<Visitor> {
  const hub = openNetwork(":memory:");
  const keys = loadKeys(
    "pages",
    CAST.map((m) => m.displayName),
    tempFolder(),
  );
  const team = await joinTeam({ hub, keys, llm: new Llm({ mode: "replay" }) });
  return { id: "pages", hub, team, run: null, lab: null };
}
const until = async (check: () => boolean) => {
  for (let i = 0; i < 400 && !check(); i++) await sleep(5);
  expect(check()).toBe(true);
};
const agent = (visitor: Visitor, name: string) => {
  const found = networkView(visitor.hub).find((a) => a.name === name);
  if (!found) throw new Error(`No ${name}`);
  return found;
};
const jobOf = (visitor: Visitor) => teacherView(visitor.hub, null).job;
/** Starts a class and waits until this agent has accepted its work. */
async function untilWorking(visitor: Visitor, classNumber: number, name: string) {
  startJob(visitor, classNumber, new PausedLlm(40));
  await until(() => agent(visitor, name).workingOn !== null);
}

test.each([
  1, 2, 3, 4, 5,
])("class %i: pausing Quill while it writes stops it, and Inkwell takes over", async (n) => {
  const visitor = await newVisitor();
  await untilWorking(visitor, n, "Quill");
  expect(pauseAgent(visitor, agent(visitor, "Quill").id, "Paused by the teacher").ok).toBe(true);
  expect(agent(visitor, "Quill")).toMatchObject({
    status: "paused",
    workingOn: null,
    trust: 50,
    history: [],
  });
  await until(() => !visitor.run?.active);

  expect(visitor.run?.problem).toBeNull();
  expect(jobOf(visitor)?.status).toBe("ready");
  const writers = jobOf(visitor)?.team.filter((m) => m.skill === "write_practice");
  expect(writers?.map((m) => [m.name, m.status])).toEqual([
    ["Quill", "CANCELLED"],
    ["Inkwell", "PASSED"],
  ]);
  const { entries } = activityView(visitor.hub);
  expect(entries.find((e) => e.did === "Paused Quill")).toMatchObject({ who: "Teacher", byPerson: true });
  expect(entries.some((e) => e.who === "Quill" && e.did.startsWith("Handed in"))).toBe(false);
});

test.each([1, 2, 3, 4, 5])("class %i: pausing Proof while it checks lets Tally take over", async (n) => {
  const visitor = await newVisitor();
  await untilWorking(visitor, n, "Proof");
  pauseAgent(visitor, agent(visitor, "Proof").id, "Paused by the teacher");
  await until(() => !visitor.run?.active);
  expect(visitor.run?.problem).toBeNull();
  expect(jobOf(visitor)?.status).toBe("ready");
  expect(jobOf(visitor)?.team.map((m) => [m.name, m.status])).toContainEqual(["Tally", "PASSED"]);
});

test("pausing the agent that leads the job stops the job without an error", async () => {
  const visitor = await newVisitor();
  await untilWorking(visitor, 1, "Quill");
  pauseAgent(visitor, agent(visitor, "Ada").id, "Checking it");
  await until(() => !visitor.run?.active);
  expect(jobOf(visitor)?.status).toBe("stopped");
  expect(visitor.run?.problem).toBeNull();
});

test("an agent paused and resumed before its turn still does its work", async () => {
  const visitor = await newVisitor();
  await untilWorking(visitor, 1, "Quill");
  const { id } = agent(visitor, "Proof");
  pauseAgent(visitor, id, "Wait");
  resumeAgent(visitor, id, "Carry on");
  await until(() => !visitor.run?.active);
  expect(jobOf(visitor)?.team.map((m) => [m.name, m.status])).toContainEqual(["Proof", "PASSED"]);
});

test("the network page shows real permissions, data access and trust history", async () => {
  const visitor = await newVisitor();
  expect(agent(visitor, "Quill").permissions).toEqual(["submit_work"]);
  expect(agent(visitor, "Ada").data.sees).toBe("none");
  await untilWorking(visitor, 1, "Ada");
  expect(agent(visitor, "Ada").data).toMatchObject({ sees: "rows" });
  expect(agent(visitor, "Tally").data.why).toBe("Its work does not need student answers.");
  await until(() => !visitor.run?.active);
  expect(agent(visitor, "Ada").history).toMatchObject([
    {
      points: 4,
      trust: 54,
      reason: "The work passed every check",
      job: { classNumber: 1, skill: "diagnose" },
    },
  ]);
  stopEverything(visitor, "Stopped by the teacher");
  expect(agent(visitor, "Ada").data.why).toBe("Everything is stopped.");
});

test("activity is newest first, puts causes before verdicts, and names nobody and nothing secret", async () => {
  const visitor = await newVisitor();
  expect(activityView(visitor.hub).hasJob).toBe(false);
  await untilWorking(visitor, 1, "Ada");
  await until(() => !visitor.run?.active);
  const jobId = jobOf(visitor)?.id ?? "";
  approve(visitor.hub, jobId, "Approved by the teacher");
  stopEverything(visitor, "Stopped by the teacher");
  resumeAll(visitor.hub, "Resumed by the teacher");
  const { entries } = activityView(visitor.hub);
  expect(entries.filter((e) => e.byPerson).map((e) => e.did)).toEqual([
    "Turned the network back on",
    "Stopped everything",
    "Approved the practice for class 1",
    "Started class 1",
  ]);
  const told = entries.map((e) => e.did).reverse();
  expect(told.slice(5)).toEqual([
    "Started class 1",
    "Agreed to find the mistake for class 1",
    "Asked to see student answers for class 1",
    "Handed in the mistake it found for class 1",
    "Tested Ada's rule for class 1",
    "Passed Ada's work for class 1",
    "Looked for a writer for class 1",
    "Hired Quill to write the practice for class 1",
    "Agreed to write the practice for class 1",
    "Handed in its practice questions for class 1",
    "Checked the maths in Quill's questions for class 1",
    "Looked for a checker for class 1",
    "Hired Proof to check the practice for class 1",
    "Agreed to check the practice for class 1",
    "Handed in what it read in each story for class 1",
    "Passed Proof's work for class 1",
    "Passed Quill's work for class 1",
    "Approved the practice for class 1",
    "Stopped everything",
    "Turned the network back on",
  ]);
  const text = JSON.stringify([activityView(visitor.hub), networkView(visitor.hub)]);
  for (const { realName } of makeClassroom(1, "addBoth").students) expect(text).not.toContain(realName);
  for (const { publicKey } of visitor.hub.db.select().from(agents).all())
    expect(text).not.toContain(publicKey);
  expect(text).not.toMatch(/publicKey|signature|undefined|\?/);
});

test("a quarantined agent can be reset with a reason, and a refusal shows its code", () => {
  const net = new Network();
  const { Quill, Proof } = net.bots;
  Quill.send("REVIEW", { contractId: "none", subjectId: Proof.id, stars: 5, text: "Good" });
  expect(activityView(net.hub).entries[0]).toMatchObject({
    who: "Quill",
    did: "Tried to leave a review",
    refused: true,
    code: "NO_CONTRACT",
  });
  net.hub.db.update(agents).set({ status: "quarantined" }).run();
  expect(networkView(net.hub)[1]).toMatchObject({ canBeReset: true, canBeHired: false });
  expect(resetTrust(net.hub, Quill.id, " ").ok).toBe(false);
  resetTrust(net.hub, Quill.id, "It was a mistake");
  expect(networkView(net.hub)[1]).toMatchObject({ status: "active", trust: 50 });
  expect(activityView(net.hub).entries[0]).toMatchObject({
    did: "Reset Quill",
    why: "It was a mistake.",
    result: "Trust did not change. It can work again",
  });
});
