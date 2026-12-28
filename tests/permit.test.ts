import { expect, test } from "vitest";
import { issuePermit, narrowPermit, PERMIT, type Permit, readPermit } from "@/core/permit";
import { MINUTE, Network } from "./helpers";

/** Ada has accepted a job and holds its permit. */
function working() {
  const net = new Network();
  const { contractId } = net.post();
  const { permit } = net.bots.Ada.ok("ACCEPT", { contractId });
  return { net, contractId, permit: permit as Permit, Ada: net.bots.Ada };
}
const ask = ({ Ada, contractId }: ReturnType<typeof working>, permit: Permit) =>
  Ada.send("GET_DATA", { contractId, permit });

test("the permit that came with the work opens the data", () => {
  const work = working();
  expect(ask(work, work.permit)).toMatchObject({ ok: true, data: { tier: "rows" } });
});

test("no permit means no data", () => {
  const { Ada, contractId } = working();
  Ada.permits.clear();
  expect(Ada.send("GET_DATA", { contractId })).toMatchObject({ reasonCode: "NO_PERMIT" });
});

test("anyone can narrow a permit, and narrowing cannot be undone", () => {
  const work = working();
  const narrow = narrowPermit(work.permit, PERMIT.totalsOnly);
  expect(ask(work, narrow)).toMatchObject({ ok: true, data: { tier: "totals" } });
  const undone = { ...narrow, conditions: narrow.conditions.slice(0, -1) };
  expect(ask(work, undone)).toMatchObject({ reasonCode: "BAD_PERMIT" });
});

test("changing, removing or adding a condition by hand is refused", () => {
  const work = working();
  const { conditions } = work.permit;
  const attempts = [
    { ...work.permit, conditions: [] },
    { ...work.permit, conditions: conditions.slice(1) },
    { ...work.permit, conditions: [...conditions].reverse() },
    { ...work.permit, conditions: [...conditions.slice(0, 2), PERMIT.until(9e15)] },
    { ...work.permit, id: "another" },
    { ...work.permit, sig: "0".repeat(64) },
  ];
  for (const permit of attempts) expect(ask(work, permit)).toMatchObject({ reasonCode: "BAD_PERMIT" });
});

test("a permit from another job, another agent or another network is refused", () => {
  const work = working();
  const other = work.net.post("subBoth", 4);
  const { permit } = work.Ada.ok("ACCEPT", { contractId: other.contractId });
  expect(ask(work, permit)).toMatchObject({ reasonCode: "BAD_PERMIT" });
  expect(ask(work, working().permit)).toMatchObject({ reasonCode: "BAD_PERMIT" });
  const secret = Buffer.from("secret");
  const theirs = issuePermit(secret, "c", [PERMIT.agent("ada")]);
  const use = { contractId: "c", now: 0 };
  expect(readPermit(secret, theirs, { ...use, agentId: "ada" }).ok).toBe(true);
  expect(readPermit(secret, theirs, { ...use, agentId: "shade" }).ok).toBe(false);
});

test("it stops at the deadline, and an unknown condition is refused, not ignored", () => {
  const secret = Buffer.from("secret");
  const permit = issuePermit(secret, "c", [PERMIT.until(5 * MINUTE)]);
  const use = { agentId: "a", contractId: "c" };
  expect(readPermit(secret, permit, { ...use, now: 5 * MINUTE }).ok).toBe(true);
  expect(readPermit(secret, permit, { ...use, now: 5 * MINUTE + 1 }).ok).toBe(false);
  expect(readPermit(secret, narrowPermit(permit, "colour = blue"), { ...use, now: 0 }).ok).toBe(false);
});

test("a good permit never beats low trust: the same permit shows less after a failure", () => {
  const work = working();
  const second = work.net.post("subBoth", 4);
  const { permit } = work.Ada.ok("ACCEPT", { contractId: second.contractId });
  const output = { rule: { top: "2 * a", bottom: "b + 1" }, explanation: "A guess." };
  work.Ada.ok("SUBMIT", { contractId: work.contractId, output });
  expect(work.Ada.trust).toBe(30);
  expect(work.Ada.ok("GET_DATA", { contractId: second.contractId, permit }).tier).toBe("totals");
});
