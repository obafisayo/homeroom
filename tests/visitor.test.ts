import { randomUUID } from "node:crypto";
import { existsSync, rmSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { addressOf, isHttps } from "@/server/proxy";

const sent = { cookie: undefined as string | undefined, headers: new Headers() };
const set = vi.fn();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (sent.cookie ? { value: sent.cookie } : undefined), set }),
  headers: async () => sent.headers,
}));

const files = (id: string) => [
  ...["", "-wal", "-shm"].map((end) => `data/visitors/${id}.sqlite${end}`),
  `data/keys/${id}.json`,
];
const made: string[] = [];
/** Loading the module again with an empty store is what a restart looks like. */
async function restart() {
  const store = globalThis as {
    homeroomVisitors?: Map<string, Promise<{ hub: { db: { $client: { close(): void } } } }>>;
  };
  for (const visitor of store.homeroomVisitors?.values() ?? []) (await visitor).hub.db.$client.close();
  store.homeroomVisitors = undefined;
  vi.resetModules();
  return (await import("@/server/visitor")).currentVisitor;
}
afterEach(async () => {
  await restart();
  for (const file of made.splice(0).flatMap(files)) rmSync(file, { force: true });
  set.mockClear();
  sent.headers = new Headers();
});

test("rate limits use the visitor's address, and the cookie is Secure only over https", async () => {
  const railway = new Headers({
    "x-real-ip": "203.0.113.9",
    "x-forwarded-for": "10.0.0.1, 100.64.0.2",
    "x-forwarded-proto": "https",
  });
  expect(addressOf(railway)).toBe("203.0.113.9");
  expect(addressOf(new Headers({ "x-forwarded-for": "6.6.6.6, 198.51.100.4" }))).toBe("198.51.100.4");
  expect(addressOf(new Headers())).toBe("local");

  for (const [headers, secure] of [
    [railway, true],
    [new Headers(), false],
  ] as const) {
    sent.cookie = undefined;
    sent.headers = headers;
    const visitor = await (await restart())({ create: true });
    made.push(visitor.id);
    expect(isHttps(headers)).toBe(secure);
    expect(set).toHaveBeenLastCalledWith(
      "homeroom",
      visitor.id,
      expect.objectContaining({ secure, httpOnly: true }),
    );
  }
});

test("a visitor whose file was lost in a restart gets a fresh network, not an error", async () => {
  const id = randomUUID();
  made.push(id);
  sent.cookie = id;
  const first = await (await restart())();
  expect(first.id).toBe(id);

  let open = await restart();
  for (const file of files(id)) rmSync(file, { force: true });
  // Two requests at once must share one network.
  const [one, two] = await Promise.all([open(), open()]);
  expect(one).toBe(two);
  expect(one.team.members.size).toBe(5);

  open = await restart();
  rmSync(`data/keys/${id}.json`);
  expect((await open()).team.members.size).toBe(5);

  open = await restart();
  expect(existsSync(`data/visitors/${id}.sqlite`)).toBe(true);
  expect((await open()).id).toBe(id);
  sent.cookie = "../../etc/passwd";
  await expect(open()).rejects.toMatchObject({ status: 400 });
});
