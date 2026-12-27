import { readdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { expect, test } from "vitest";
import { z } from "zod";
import { AgentClient, httpTransport } from "@/agents/client";
import { loadKeys } from "@/agents/keys";
import { cassetteName, Llm, llmFromEnv } from "@/agents/llm";
import { handleEnvelope } from "@/hub/hub";
import { demoInvite, openNetwork } from "@/hub/seed";
import { fakeModel, perfect, runTeam, tempFolder } from "./fake-ai";

const CLASS = { classSeed: 1, ruleName: "addBoth" } as const;
const prompt = { role: "checker", version: 1, system: "You read", schema: z.object({ x: z.number() }) };
const never = new AbortController().signal;
const failing = (isRetryable: boolean) =>
  new MockLanguageModelV4({
    doGenerate: async () => {
      throw new APICallError({
        message: "Nope",
        url: "x",
        requestBodyValues: {},
        statusCode: 429,
        isRetryable,
      });
    },
  });

test("the file name depends on role, version and input, but not on the order of fields", () => {
  const name = cassetteName(prompt, { a: 1, b: 2 });
  expect(name).toMatch(/^[0-9a-f]{64}\.json$/);
  expect(cassetteName(prompt, { b: 2, a: 1 })).toBe(name);
  expect(cassetteName({ ...prompt, version: 2 }, { a: 1, b: 2 })).not.toBe(name);
  expect(cassetteName({ ...prompt, role: "writer" }, { a: 1, b: 2 })).not.toBe(name);
});

test("a recording stores the model, date and output, and asks the same question only once", async () => {
  const folder = tempFolder();
  const { model } = fakeModel({ ...perfect(CLASS), checker: () => ({ x: 7 }) });
  const llm = new Llm({ mode: "record", model, modelName: "mock:one", folder });
  const first = await llm.ask(prompt, {}, never);
  expect(await llm.ask(prompt, {}, never)).toEqual(first);
  expect(llm.calls).toBe(1);
  const [file] = readdirSync(folder);
  expect(JSON.parse(readFileSync(join(folder, file), "utf8"))).toEqual({
    role: "checker",
    promptVersion: 1,
    model: "mock:one",
    date: expect.stringMatching(/^\d{4}-\d\d-\d\d$/),
    output: { x: 7 },
  });
});

test("requests are spaced out to respect the limit per minute", async () => {
  const { model } = fakeModel({ ...perfect(CLASS), checker: () => ({ x: 7 }) });
  const llm = new Llm({ mode: "live", model, requestsPerMinute: 600 });
  const start = Date.now();
  for (let i = 0; i < 3; i++) await llm.ask(prompt, { i }, never);
  expect(Date.now() - start).toBeGreaterThanOrEqual(195);
});

test("a busy provider is asked three times, a flat no only once, and neither costs trust", async () => {
  for (const [retry, calls] of [
    [true, 3],
    [false, 1],
  ] as const) {
    const team = await runTeam(CLASS, { model: failing(retry) });
    await expect(team.run()).rejects.toThrow("The AI provider said no (HTTP 429): Nope");
    expect(team.llm.calls).toBe(calls);
    expect(team.said.at(-1)).toBe("Ada: Declined: CANNOT_MEET_CHECKS");
  }
});

test("settings: replay needs no key, and each mistake is named without showing a key", () => {
  expect(llmFromEnv({}).mode).toBe("replay");
  const model = { LLM_MODE: "live", LLM_MODEL: "google:some-model" };
  expect(() => llmFromEnv(model)).toThrow("live mode needs GOOGLE_GENERATIVE_AI_API_KEY");
  expect(llmFromEnv({ ...model, GOOGLE_GENERATIVE_AI_API_KEY: "secret" }).mode).toBe("live");
  expect(() => llmFromEnv({ LLM_MODE: "live", LLM_MODEL: "some-model" })).toThrow("LLM_MODEL must look like");
  expect(() => llmFromEnv({ LLM_MODE: "fake" })).toThrow("LLM_MODE must be");
  expect(() => llmFromEnv({}, true)).toThrow("LLM_MODEL must look like");
});

test("keys are kept between runs, private to this user, and cannot be written elsewhere", () => {
  const folder = tempFolder();
  const id = () =>
    new AgentClient(loadKeys("visitor-1", ["Ada"], folder).Ada, async () => ({ ok: true, data: 0 })).id;
  expect(id()).toBe(id());
  if (process.platform !== "win32") expect(statSync(join(folder, "visitor-1.json")).mode & 0o777).toBe(0o600);
  expect(() => loadKeys("../elsewhere", ["Ada"], folder)).toThrow("Not a valid visitor name");
});

test("an agent can reach the hub over HTTP in the same way", async () => {
  const hub = openNetwork(":memory:");
  const server = createServer(async (request, response) => {
    let text = "";
    for await (const part of request) text += part;
    response.end(JSON.stringify(handleEnvelope(hub, JSON.parse(text))));
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const client = new AgentClient(loadKeys("http", ["Ada"], tempFolder()).Ada, httpTransport(url));
  const body = { publicKey: client.publicKey, invite: demoInvite("Maple Grove School") };
  const reply = await client.send("REGISTER", {
    ...body,
    displayName: "Ada",
    skills: ["diagnose"],
    about: "",
  });
  server.close();
  expect(reply).toMatchObject({ ok: true, data: { agentId: client.id } });
});
