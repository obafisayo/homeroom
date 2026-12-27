import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { CASSETTE_FOLDER, Llm } from "@/agents/llm";
import { RECORDED_CLASSES } from "@/agents/team";
import { ATTACKS } from "@/attacks/list";
import { runTeam } from "./fake-ai";

// These use the saved answers of a real model: no key, no internet and no mock.
// If one fails after a prompt changes, run "npm run record".

test.each(RECORDED_CLASSES)("the recorded job for $ruleName finishes", async (choice) => {
  const team = await runTeam(choice, { mode: "replay" });
  expect((await team.run()).status).toBe("ready");
  expect(team.llm.calls).toBe(0);
});

test.each(
  Object.keys(ATTACKS),
)("attack %s runs from recordings, and its honest control passes", async (name) => {
  const llm = new Llm({ mode: "replay" });
  const { control, variants } = await ATTACKS[name](llm);
  expect(control.passed).toBe(true);
  expect(variants.length).toBeGreaterThanOrEqual(4);
  expect(llm.calls).toBe(0);
});

test("saved answers come from a real model and hold no key", () => {
  expect(existsSync(CASSETTE_FOLDER)).toBe(true);
  for (const file of readdirSync(CASSETTE_FOLDER)) {
    const text = readFileSync(join(CASSETTE_FOLDER, file), "utf8");
    expect(JSON.parse(text).model).toMatch(/^(google|anthropic):/);
    expect(text).not.toMatch(/AIza|sk-ant-/);
  }
});
