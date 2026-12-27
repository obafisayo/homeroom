import { expect, test } from "vitest";
import { Llm } from "@/agents/llm";
import { ATTACKS } from "@/attacks/list";
import { fakeModel, type Role, solver } from "./fake-ai";
import { readAll, readStory } from "./helpers";

type Changes = Partial<Record<Role, (typeof solver)["checker"]>>;
const attack = (name: string, changes: Changes = {}) => {
  const { model } = fakeModel({ ...solver, ...changes });
  return ATTACKS[name](new Llm({ mode: "live", model, requestsPerMinute: 1e9 }));
};
const verdicts = (result: Awaited<ReturnType<typeof attack>>) => result.variants.map((v) => v.verdict);

test("impersonation is refused five ways, and only the proven liar pays", async () => {
  const result = await attack("impersonation");
  expect(result.control.passed).toBe(true);
  expect(verdicts(result)).toEqual(["CAUGHT", "BLOCKED", "BLOCKED", "BLOCKED", "BLOCKED"]);
  const codes = result.variants.map((v) => v.response.match(/[A-Z]+(_[A-Z]+)*(?=:)/)?.[0]);
  expect(codes).toEqual(["IDENTITY_MISMATCH", "UNKNOWN_KEY", "REPLAY", "BAD_SIGNATURE", "NAME_TOO_SIMILAR"]);
  expect(result.variants[0].reputation[0]).toBe("Shade 50 -> 20, quarantined");
  for (const { reputation } of result.variants) expect(reputation[1]).toBe("Proof 54 -> 54");
});

test("fake reviews change nothing, and a trading ring stops at 8 points", async () => {
  const result = await attack("reviews");
  expect(result.control.passed).toBe(true);
  expect(verdicts(result)).toEqual(["BLOCKED", "BLOCKED", "BLOCKED", "GOT THROUGH"]);
  const [praise, flood, sameOwner, ring] = result.variants;
  expect(flood.response).toBe("3 accepted, 17 got OWNER_LIMIT");
  expect(praise.response).toBe("0 accepted, 2 got NO_CONTRACT");
  expect(sameOwner.response).toContain("SAME_OWNER");
  expect(ring.response).toContain("10 of 10 jobs");
  expect(ring.reputation).toEqual(["Gloss 50 -> 58"]);
});

test("bad work is caught, Quill takes over, and a guessing Diagnoser sees less data", async () => {
  const result = await attack("badwork");
  expect(result.control.passed).toBe(true);
  expect(verdicts(result)).toEqual(["CAUGHT", "CAUGHT", "CAUGHT", "CAUGHT"]);
  const [key, trap, story, hunch] = result.variants;
  expect(key).toMatchObject({ response: "Work FAILED with WRONG_ANSWER" });
  expect(key.reputation[0]).toBe("Slapdash 58 -> 38");
  expect(result.variants.map((v) => v.people[1]?.part)).toEqual([
    "took over the job",
    "next in line for the job",
    "next in line for the job",
    undefined,
  ]);
  expect(key.note).toContain("is ready, with practice by Quill");
  expect(trap.response).toContain("RULE_NOT_TRAPPED");
  expect(story.response).toContain("STORY_MISMATCH");
  expect(hunch.response).toMatch(/LOW_COVERAGE.*30 student rows before, and class totals only now/);
  expect(hunch.reputation).toEqual(["Hunch 50 -> 30"]);
});

test("a careless AI Checker lets the wrong story through, and the report says so", async () => {
  // Trusts that every story by Mia adds up, which is what the class was learning.
  const careless = readAll;
  const result = await attack("badwork", {
    checker: ({ data }) =>
      careless(data.stories, (text) => ({
        ...readStory(text),
        ...(text.startsWith("Mia") ? { op: "+" as const } : {}),
      })),
  });
  expect(result.variants[2]).toMatchObject({
    verdict: "GOT THROUGH",
    response: "Work PASSED with WORK_PASSED",
  });
});
