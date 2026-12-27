import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { loadKeys } from "@/agents/keys";
import { Llm } from "@/agents/llm";
import { joinTeam } from "@/agents/team";
import { explain } from "@/app/ui/attack-words";
import { ATTACKS } from "@/attacks/list";
import { makeClassroom } from "@/core/classroom";
import { summarise } from "@/eval/summary";
import { trustOf } from "@/hub/agents";
import { stopAll } from "@/hub/control";
import { CAST, openNetwork } from "@/hub/seed";
import { runAttack } from "@/server/attack";
import { measuredResults } from "@/server/results";
import type { Visitor } from "@/server/visitor";
import { tempFolder } from "./fake-ai";

async function newVisitor(): Promise<Visitor> {
  const hub = openNetwork(":memory:");
  const names = CAST.map((m) => m.displayName);
  const team = await joinTeam({
    hub,
    keys: loadKeys("lab", names, tempFolder()),
    llm: new Llm({ mode: "replay" }),
  });
  return { id: "lab", hub, team, run: null, lab: null };
}

test("an attack never touches the visitor's own network, and a stopped network runs none", async () => {
  const visitor = await newVisitor();
  const trust = () => [...visitor.team.members.keys()].map((id) => trustOf(visitor.hub, id));
  const before = trust();
  const result = await runAttack(visitor, "impersonation");
  expect(result.control.workers).toEqual(["Ada", "Quill", "Proof"]);
  expect(trust()).toEqual(before);
  expect(visitor.lab).toBeNull();
  await expect(runAttack(visitor, "constructor")).rejects.toMatchObject({ status: 404 });
  stopAll(visitor.hub, "Stopped by the teacher");
  await expect(runAttack(visitor, "impersonation")).rejects.toMatchObject({ status: 409 });
});

test("every attempt has plain words, and Hunch's rows become totals with no real names", async () => {
  const llm = new Llm({ mode: "replay" });
  const results = await Promise.all(Object.values(ATTACKS).map((run) => run(llm)));
  for (const variant of results.flatMap((r) => r.variants)) {
    const { did, knew } = explain(variant);
    expect(knew).not.toContain("reason code");
    if (variant.verdict !== "GOT THROUGH") expect(did).not.toMatch(/[A-Z]{3,}/);
    else expect(variant.note).toBeTruthy();
  }
  const data = results[2].variants.find((v) => v.data)?.data;
  expect(data?.before?.rows).toHaveLength(30);
  expect(data?.after?.rows).toBeUndefined();
  expect(data?.after?.totals).toHaveLength(8);
  for (const { realName } of makeClassroom(4, "subBoth").students)
    expect(JSON.stringify(results)).not.toContain(realName);
});

test("the results page counts the same numbers as the summary, and follows the files", () => {
  const real = measuredResults();
  expect(real.limits.length).toBeGreaterThan(0);
  const folder = mkdtempSync(join(tmpdir(), "results-"));
  const rows = {
    model: "test:model",
    started: "2026-01-02",
    calls: 3,
    diagnosis: [
      {
        seed: 101,
        ruleName: "lcdOnly",
        result: "PASSED",
        rule: { top: "a", bottom: "b" },
        hidden: { matched: 7, wrong: 9 },
        sameAsReal: false,
      },
      {
        seed: 102,
        ruleName: "addBoth",
        result: "NO_RULE_FOUND",
        rule: null,
        hidden: null,
        sameAsReal: false,
      },
    ],
    honest: [],
    attack: [],
  };
  writeFileSync(join(folder, "results.json"), JSON.stringify(rows));
  writeFileSync(join(folder, "summary.md"), summarise(rows as never));
  const read = measuredResults(folder);
  expect(read).toMatchObject({ model: "test:model", classes: 2, trulyRight: 0, passedTest: 1, noAnswer: 1 });
  expect(read.nearMisses).toHaveLength(1);
});
