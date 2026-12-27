import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MockLanguageModelV4 } from "ai/test";
import { loadKeys } from "@/agents/keys";
import { Llm, type Mode } from "@/agents/llm";
import { type ClassChoice, joinTeam, runJob } from "@/agents/team";
import { type Question, RULE_NAMES, type RuleName, TABLE_RULES } from "@/core/questions";
import { applyRule } from "@/core/rule";
import { jobSummary } from "@/hub/progress";
import { CAST, openNetwork } from "@/hub/seed";
import { goodPractice, readAll } from "./helpers";

export type Role = "diagnoser" | "writer" | "checker";
export type Asked = { role: Role; system: string; text: string; data: ReturnType<typeof JSON.parse> };
type Reply = (asked: Asked) => unknown;

const roleOf = (system: string): Role =>
  system.startsWith("You study") ? "diagnoser" : system.startsWith("You write") ? "writer" : "checker";

export function parseSum(text: string): Question {
  const [, a, b, op, c, d] = text.match(/^(\d+)\/(\d+) ([-+*]) (\d+)\/(\d+)$/) ?? [];
  return { id: "", a: +a, b: +b, op: op as Question["op"], c: +c, d: +d };
}

/** What a perfect model would say. It is told the class's rule, which a real model never is. */
export const perfect = (choice: ClassChoice): Record<Role, Reply> => ({
  diagnoser: () => {
    const { top, bottom } = TABLE_RULES[choice.ruleName];
    return { working: "", candidates: [{ top, bottom, explanation: "They use the wrong rule." }] };
  },
  writer: ({ data }) => ({
    questions: goodPractice(data.op, data.rule, data.quiz.map(parseSum)).map((q) => ({ ...q, working: "" })),
  }),
  checker: ({ data }) => readAll(data.stories),
});

/** A perfect model for any class. It looks for the table rule that gives the most common wrong answer. */
export const solver: Record<Role, Reply> = {
  ...perfect({ classSeed: 1, ruleName: "addBoth" }),
  diagnoser: ({ data }) => {
    const fits = (name: RuleName) =>
      data.questions.every(({ question, wrong }: { question: string; wrong: { answer: string }[] }) => {
        const answer = applyRule(TABLE_RULES[name], parseSum(question));
        return `${answer?.n}/${answer?.d}` === wrong[0].answer;
      });
    const { top, bottom } = TABLE_RULES[RULE_NAMES.find(fits) ?? "addBoth"];
    return { working: "", candidates: [{ top, bottom, explanation: "They use the wrong rule." }] };
  },
};

/** A mock model that answers by role and keeps everything it was asked. */
export function fakeModel(replies: Record<Role, Reply>) {
  const asked: Asked[] = [];
  const model = new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      const system = String(prompt.find((m) => m.role === "system")?.content);
      const user = prompt.find((m) => m.role === "user")?.content as { text: string }[];
      const text = user[0].text;
      const role = roleOf(system);
      const question = { role, system, text, data: JSON.parse(text.slice(6, -7)) };
      asked.push(question);
      const reply = await replies[role](question);
      return {
        content: [{ type: "text", text: typeof reply === "string" ? reply : JSON.stringify(reply) }],
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
          outputTokens: { total: 1, text: 1, reasoning: undefined },
        },
        warnings: [],
      };
    },
  });
  return { model, asked };
}

export const tempFolder = () => mkdtempSync(join(tmpdir(), "homeroom-"));
const names = CAST.map((member) => member.displayName);

/** Runs a whole job in its own network. */
export async function runTeam(
  choice: ClassChoice,
  options: { model?: MockLanguageModelV4; mode?: Mode; folder?: string; signal?: AbortSignal } = {},
) {
  const clock = { time: Date.parse("2026-12-27T12:00:00.000Z") };
  const hub = openNetwork(":memory:", () => clock.time);
  const { model, mode = "live", folder, signal } = options;
  const llm = new Llm({ mode, model, folder, modelName: "mock", requestsPerMinute: 1e9 });
  const said: string[] = [];
  const say = (name: string, text: string) => said.push(`${name}: ${text}`);
  const team = await joinTeam({ hub, keys: loadKeys("test", names, tempFolder()), llm, signal, say });
  const run = async () => {
    const { jobId, status } = await runJob(team, choice);
    const work = jobSummary(hub, jobId).map(({ contractId: _, ...rest }) => rest);
    return { status, work };
  };
  return { hub, llm, said, clock, run };
}
