import { setTimeout as sleep } from "node:timers/promises";
import { MockLanguageModelV4 } from "ai/test";
import { eq } from "drizzle-orm";
import { expect } from "vitest";
import { loadKeys } from "@/agents/keys";
import { Llm } from "@/agents/llm";
import { joinTeam } from "@/agents/team";
import type { TaskSkill } from "@/core/schemas";
import {
  applyEdit,
  checkEdit,
  checkSecondPhoto,
  type Edit,
  measureLight,
  photoBrief,
} from "@/core/studio/photo";
import type { Look } from "@/core/studio/poster";
import { englishLesson } from "@/core/subjects/english";
import { mathsLesson } from "@/core/subjects/maths";
import { scienceLesson } from "@/core/subjects/science";
import { jobs } from "@/hub/db";
import { CAST, openNetwork } from "@/hub/seed";
import type { Visitor } from "@/server/visitor";
import { tempFolder } from "./fake-ai";

const text = (part: Look["texts"][number]["part"], y: number, h: number, size: number, colour: string) => ({
  ...{ part, x: 40, y, w: 520, h, size, colour, align: "left" as const },
});
const look = (background: string, colour: string): Look => ({
  background,
  shapes: [{ x: 0, y: 760, w: 600, h: 40, fill: colour, oval: false }],
  texts: [
    text("title", 40, 240, 60, colour),
    text("when", 300, 100, 34, colour),
    text("where", 420, 100, 34, colour),
    text("call", 540, 100, 34, colour),
  ],
});
export const good = { looks: [look("#FFFFFF", "#14213D"), look("#14213D", "#FFFFFF")] };

/** An edit found by trying crops, as a careful person would. */
export function goodEdit(seed: number): Edit {
  const { photo, second, ratio } = photoBrief(seed);
  const s = photo.subject;
  for (let k = 5; k < 60; k++) {
    const [w, h] = [ratio[0] * k, ratio[1] * k];
    if (w < s.w + 8 || h < s.h + 8 || w > photo.width || h > photo.height) continue;
    const x = Math.max(0, Math.min(photo.width - w, Math.round(s.x + s.w / 2 - w / 2)));
    const y = Math.max(0, Math.min(photo.height - h, Math.round(s.y + s.h / 2 - h / 2)));
    for (const contrast of [1, 1.4]) {
      const { mean } = measureLight(applyEdit(photo, { crop: { x, y, w, h }, brightness: 0, contrast }));
      const edit = { crop: { x, y, w, h }, brightness: 130 - mean, contrast };
      if (!checkEdit(photo, ratio, edit).length && !checkSecondPhoto(second, edit).length) return edit;
    }
  }
  throw new Error(`No edit works for ${seed}`);
}

/** A model that answers each kind of task from its seed, or whatever `replies` says. */
export function model(hub: Visitor["hub"], replies: Partial<Record<TaskSkill, () => unknown>> = {}) {
  const asked: string[] = [];
  const reply = (): unknown => {
    const job = hub.db.select().from(jobs).where(eq(jobs.status, "open")).get();
    if (!job?.task) throw new Error("No task is open");
    if (replies[job.task]) return replies[job.task]?.();
    if (job.task === "design") return good;
    if (job.task === "edit_image") return { working: "", ...goodEdit(job.classSeed) };
    const { task, classSeed } = job;
    const mistake =
      task === "science"
        ? scienceLesson(classSeed).mistake
        : task === "english"
          ? englishLesson(classSeed).mistake
          : mathsLesson(classSeed, task).mistake;
    const explanation = "They use the wrong step.";
    return job.task !== "english"
      ? { working: "", candidates: [{ ...mistake, explanation }] }
      : { working: "", candidates: [{ rule: mistake, explanation }] };
  };
  const mock = new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      asked.push(JSON.stringify(prompt));
      return {
        content: [{ type: "text", text: JSON.stringify(reply()) }],
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
          outputTokens: { total: 1, text: 1, reasoning: undefined },
        },
        warnings: [],
      };
    },
  });
  return { llm: new Llm({ mode: "live", model: mock, requestsPerMinute: 1e9 }), asked };
}

export async function newVisitor(): Promise<Visitor> {
  const hub = openNetwork(":memory:");
  const names = CAST.map((m) => m.displayName);
  const keys = loadKeys("subjects", names, tempFolder());
  const team = await joinTeam({ hub, keys, llm: new Llm({ mode: "replay" }) });
  return { id: "subjects-test", hub, team, run: null, lab: null, problems: new Map() };
}
export const finished = async (visitor: Visitor) => {
  for (let i = 0; i < 600 && visitor.run?.active; i++) await sleep(5);
  expect(visitor.run?.active).toBe(false);
};
