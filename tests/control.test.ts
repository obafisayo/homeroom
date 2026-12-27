import { beforeEach, expect, test } from "vitest";
import { pause, resetTrust, resume, resumeAll, stopAll } from "@/hub/control";
import { MINUTE, Network } from "./helpers";

let net: Network;
beforeEach(() => {
  net = new Network();
});
const failWriter = (seed: number) =>
  net.written(net.diagnosed("addBoth", seed).contractId, net.bots.Quill, (list) => {
    list.pop();
  });

test("stopAll blocks every agent, cancels open work and costs nobody trust", () => {
  const { Ada, Quill } = net.bots;
  const { jobId, contractId } = net.diagnosed();
  const writing = net.hire(contractId, "write_practice", Quill).contractId;
  stopAll(net.hub, "Something looks wrong");
  for (const bot of Object.values(net.bots)) {
    expect(bot.send("DECLINE", { contractId: writing, reasonCode: "CANNOT_MEET_CHECKS" })).toMatchObject({
      reasonCode: "NETWORK_STOPPED",
    });
  }
  expect(() => net.post()).toThrow("stopped");
  expect(net.contract(writing)).toMatchObject({ status: "CANCELLED", reasonCode: "STOPPED_BY_HUMAN" });
  expect(net.jobStatus(jobId)).toBe("stopped");
  net.time += 10 * MINUTE;
  resumeAll(net.hub, "Checked, all fine");
  net.post("addBoth", 2);
  expect([Ada.trust, Quill.trust]).toEqual([54, 50]);
});

test("a paused agent is refused and not hired until resumed", () => {
  const { Ada, Quill, Inkwell } = net.bots;
  const { contractId } = net.diagnosed();
  const writing = net.hire(contractId, "write_practice", Quill).contractId;
  expect(pause(net.hub, Quill.id, "Asked by its owner").ok).toBe(true);
  expect(Quill.send("SUBMIT", { contractId: writing, output: {} })).toMatchObject({
    reasonCode: "AGENT_PAUSED",
  });
  const found = Ada.ok("DISCOVER", { contractId, skill: "write_practice" });
  expect(found.ranked.map((c: { agentId: string }) => c.agentId)).toEqual([Inkwell.id]);
  expect(found.excluded).toContainEqual({
    agentId: Quill.id,
    displayName: "Quill",
    reasonCode: "AGENT_PAUSED",
  });
  resume(net.hub, Quill.id, "Fixed");
  expect(Quill.send("SUBMIT", { contractId: writing, output: {} })).toMatchObject({
    reasonCode: "BAD_STATE",
  });
  expect(Quill.trust).toBe(50);
});

test("pausing the Diagnoser stops the job it leads", () => {
  const { jobId } = net.diagnosed();
  pause(net.hub, net.bots.Ada.id, "Checking it");
  expect(net.jobStatus(jobId)).toBe("stopped");
});

test("HUMAN_RESET brings trust to exactly 40, and is outside the owner cap", () => {
  const { Quill } = net.bots;
  failWriter(1);
  expect(Quill.trust).toBe(30);
  expect(resetTrust(net.hub, Quill.id, "")).toMatchObject({ reasonCode: "NO_REASON" });
  expect(resetTrust(net.hub, Quill.id, "Its owner fixed a bug")).toEqual({ ok: true, data: { points: 10 } });
  expect(Quill.trust).toBe(40);
  failWriter(2);
  expect(Quill.send("DECLINE", { contractId: "x", reasonCode: "CANNOT_MEET_CHECKS" })).toMatchObject({
    reasonCode: "AGENT_QUARANTINED",
  });
  expect(pause(net.hub, Quill.id, "Try to escape quarantine")).toMatchObject({ reasonCode: "BAD_STATE" });
  expect(resume(net.hub, Quill.id, "Try without a reset")).toMatchObject({ reasonCode: "BAD_STATE" });
  resetTrust(net.hub, Quill.id, "One more chance");
  expect(Quill.trust).toBe(40);
  net.written(net.diagnosed("addBoth", 3).contractId, Quill); // Active and hireable again.
});

test("HUMAN_RESET is refused at 40 or above without a quarantine", () => {
  const { Quill } = net.bots;
  expect(resetTrust(net.hub, Quill.id, "Boost")).toMatchObject({ reasonCode: "RESET_NOT_NEEDED" });
  failWriter(1);
  resetTrust(net.hub, Quill.id, "Fixed");
  const before = net.counts().trust;
  expect(resetTrust(net.hub, Quill.id, "Again")).toMatchObject({ reasonCode: "RESET_NOT_NEEDED" });
  expect([Quill.trust, net.counts().trust]).toEqual([40, before]);
});

test("only HUMAN_RESET lifts a quarantine, and at 40 or above it adds no points", () => {
  const { Ada, Quill, Proof, Inkwell } = net.bots;
  const active = (bot: typeof Quill) =>
    bot.send("REVIEW", { contractId: "x", subjectId: "y", stars: 5, text: "" });
  // A long good record, so trust stays above 40 after the 30 point penalty.
  const add = net.hub.db.$client.prepare(
    "insert into trust_events (agentId, points, reasonCode, createdAt) values (?, 40, 'TEST_SETUP', 0)",
  );
  add.run(Quill.id);
  Quill.send("REVIEW", { contractId: "x", subjectId: "y", stars: 5, text: "" }, { from: Proof.id });
  expect(Quill.trust).toBe(60);
  pause(net.hub, Inkwell.id, "Paused for its own reason");

  stopAll(net.hub, "Stop");
  resumeAll(net.hub, "Go");
  expect(active(Quill)).toMatchObject({ reasonCode: "AGENT_QUARANTINED" });
  expect(active(Inkwell)).toMatchObject({ reasonCode: "AGENT_PAUSED" });
  expect(resume(net.hub, Quill.id, "Let it out")).toMatchObject({ reasonCode: "BAD_STATE" });
  expect(resume(net.hub, Ada.id, "Already active")).toMatchObject({ reasonCode: "BAD_STATE" });
  expect(active(Quill)).toMatchObject({ reasonCode: "AGENT_QUARANTINED" });

  expect(resetTrust(net.hub, Quill.id, " ")).toMatchObject({ reasonCode: "NO_REASON" });
  expect(resetTrust(net.hub, Quill.id, "Owner explained")).toEqual({ ok: true, data: { points: 0 } });
  expect(Quill.trust).toBe(60);
  expect(active(Quill)).toMatchObject({ reasonCode: "NO_CONTRACT" }); // Past step 8, so it is active.
  expect(resume(net.hub, Inkwell.id, "Done").ok).toBe(true);
});
