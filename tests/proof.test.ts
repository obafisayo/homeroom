import { generateKeyPairSync } from "node:crypto";
import { expect, test } from "vitest";
import { CHAIN_START, checkProof, hashEntry, type Proof, signAsHub, verifyHub } from "@/core/chain";
import { makeClassroom } from "@/core/classroom";
import { stopAll } from "@/hub/control";
import { events } from "@/hub/db";
import { buildProof } from "@/hub/proof";
import { Network } from "./helpers";

/** A finished job, one refused message and one stop, as a judge would download it. */
function network() {
  const net = new Network();
  const { Ada, Quill } = net.bots;
  const { contractId } = net.diagnosed("addBoth", 1);
  net.hire(contractId, "write_practice", Quill);
  Ada.send("GET_DATA", { contractId });
  stopAll(net.hub, "Stopped by the teacher");
  return net;
}
/** Through text and back, as a file would be. */
const file = (net: Network) => JSON.parse(JSON.stringify(buildProof(net.hub))) as Proof;
const failed = (proof: Proof) => checkProof(proof).filter((check) => !check.ok).length;

test("an untouched record passes every check, after being saved as text", () => {
  const proof = file(network());
  expect(checkProof(proof).filter((c) => !c.ok)).toEqual([]);
  expect(proof.receipts.length).toBe(1);
  expect(proof.messages.length).toBeGreaterThan(5);
});

test("changing, removing or reordering any entry is found", () => {
  const net = network();
  for (let i = 0; i < file(net).entries.length; i++) {
    const changed = file(net);
    changed.entries[i].reason += " ";
    expect(failed(changed)).toBeGreaterThan(0);
    const removed = file(net);
    removed.entries.splice(i, 1);
    expect(failed(removed)).toBeGreaterThan(0);
  }
  const swapped = file(net);
  swapped.entries.reverse();
  expect(failed(swapped)).toBeGreaterThan(0);
});

/** Changes one entry, then works out every hash after it again to hide the change. */
function rewrite(proof: Proof) {
  proof.entries[0].reason = "Something else happened";
  let previous = CHAIN_START;
  for (const entry of proof.entries) {
    entry.prevHash = previous;
    entry.hash = hashEntry(entry);
    previous = entry.hash;
  }
  return previous;
}

test("a rewritten chain fails without the network's key", () => {
  const proof = file(network());
  rewrite(proof);
  expect(failed(proof)).toBeGreaterThan(0);
});

test("the network itself could rewrite and seal again, but its last fingerprint would not match a saved copy", () => {
  const net = network();
  const saved = file(net).seal.lastHash;
  const proof = file(net);
  const lastHash = rewrite(proof);
  const { sig: _, ...seal } = proof.seal;
  proof.seal = signAsHub({ ...seal, lastHash }, net.hub.key);
  expect(
    checkProof(proof)
      .slice(0, 2)
      .every((c) => c.ok),
  ).toBe(true);
  expect(proof.entries.map((e) => e.hash)).not.toContain(saved);
});

test("a changed agent message, a missing one or a forged receipt is found", () => {
  const net = network();
  const changed = file(net);
  (changed.messages[0] as { body: { about: string } }).body.about = "Somebody else";
  expect(failed(changed)).toBeGreaterThan(0);
  const missing = file(net);
  missing.messages.pop();
  expect(failed(missing)).toBeGreaterThan(0);
  const forged = file(net);
  const { sig: _, ...receipt } = forged.receipts[0];
  forged.receipts[0] = signAsHub(receipt, generateKeyPairSync("ed25519").privateKey);
  expect(failed(forged)).toBeGreaterThan(0);
});

test("a refused agent gets a receipt it can check for itself", () => {
  const net = new Network();
  const reply = net.bots.Quill.send("GET_DATA", { contractId: "nothing" });
  if (reply.ok || !reply.receipt) throw new Error("Expected a refusal with a receipt");
  expect(verifyHub(reply.receipt, file(net).hubKey)).toBe(true);
  expect(reply.receipt).toMatchObject({ actorId: net.bots.Quill.id, reasonCode: reply.reasonCode });
});

test("the proof file holds no student name, student answer or hidden rule name", () => {
  const net = network();
  const text = JSON.stringify(file(net));
  for (const { realName } of makeClassroom(1, "addBoth").students) expect(text).not.toContain(realName);
  expect(text).not.toMatch(/ruleName|classSeed|realName|"rows":\[/);
  expect(net.hub.db.select().from(events).all().length).toBeGreaterThan(5);
});
