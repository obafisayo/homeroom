import { expect, test } from "vitest";
import { nameKey } from "@/core/names";
import { dataTier, pointsForPass, pointsForReset, trustFromSum } from "@/core/trust";
import { Network, readAll } from "./helpers";

test("trust starts at 50 and stays between 0 and 95", () => {
  expect([0, 8, 100, -200].map(trustFromSum)).toEqual([50, 58, 95, 0]);
});

test("one owner's jobs can earn 8 points at most", () => {
  expect([0, 4, 6, 8].map(pointsForPass)).toEqual([4, 4, 2, 0]);
});

test("data tiers change at 40 and 25", () => {
  expect([95, 70, 40, 39, 25, 24].map(dataTier)).toEqual([
    "rows",
    "rows",
    "rows",
    "totals",
    "totals",
    "none",
  ]);
});

test("a reset lands on exactly 40, even from far below 0", () => {
  for (const sum of [-20, -50, -170]) expect(trustFromSum(sum + pointsForReset(sum))).toBe(40);
});

test("names that look alike share a key", () => {
  // The last one starts with a Cyrillic letter.
  for (const name of ["Pr00f", "P r-o.o_f", "PROOF", "\u0440roof"])
    expect(nameKey(name)).toBe(nameKey("Proof"));
  expect(nameKey("Quill")).toBe(nameKey("Qu1ll"));
  expect(nameKey("Tally")).not.toBe(nameKey("Proof"));
});

test("two passes from one owner give 58, a third still 58, then a failure gives 38", () => {
  const net = new Network();
  const { Quill, Proof } = net.bots;
  const seen: number[] = [];
  for (const seed of [1, 2, 3]) {
    const lead = net.diagnosed("addBoth", seed).contractId;
    net.written(lead, Quill);
    const check = net.hire(lead, "check_practice", Proof);
    Proof.ok("SUBMIT", { contractId: check.contractId, output: readAll(check.work.stories) });
    seen.push(Quill.trust);
  }
  const lead = net.diagnosed("addBoth", 4).contractId;
  net.written(lead, Quill, (questions) => {
    questions[0].answerIndex = 1;
  });
  expect([...seen, Quill.trust]).toEqual([54, 58, 58, 38]);
});
