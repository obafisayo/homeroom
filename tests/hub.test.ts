import { generateKeyPairSync, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test } from "vitest";
import { isFresh, writePublicKey } from "@/core/envelope";
import { resumeAll, stopAll } from "@/hub/control";
import { handleEnvelope } from "@/hub/hub";
import { Bot, diagnosis, MINUTE, Network } from "./helpers";

let net: Network;
let contractId: string;
beforeEach(() => {
  net = new Network();
  contractId = net.post().contractId;
});

/** A harmless message that passes every step. */
const accept = () => net.bots.Ada.sign("ACCEPT", { contractId });
const deliver = (raw: unknown) => handleEnvelope(net.hub, raw);
const code = (raw: unknown) => {
  const reply = deliver(raw);
  return reply.ok ? "OK" : reply.reasonCode;
};

describe("the ten steps", () => {
  test("1 shape", () => {
    for (const raw of [null, "hello", {}, { ...accept(), extra: 1 }, { ...accept(), type: "HACK" }]) {
      expect(code(raw)).toBe("BAD_SHAPE");
    }
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(code({ ...accept(), type: "SUBMIT", body: { contractId, output: circular } })).toBe("BAD_SHAPE");
    const big = (size: number) => net.bots.Ada.sign("SUBMIT", { contractId, output: "x".repeat(size) });
    expect(code(big(65 * 1024))).toBe("BAD_SHAPE");
    expect(code(big(60 * 1024))).toBe("BAD_STATE"); // Reaches step 10.
    expect(code(accept())).toBe("OK");
  });

  test("2 stop switch", () => {
    stopAll(net.hub, "Fire drill");
    for (const bot of Object.values(net.bots)) {
      expect(bot.send("ACCEPT", { contractId })).toMatchObject({ reasonCode: "NETWORK_STOPPED" });
    }
    resumeAll(net.hub, "All clear");
    contractId = net.post().contractId;
    expect(code(accept())).toBe("OK");
  });

  test("3 known key", () => {
    const stranger = new Bot(net);
    expect(code(stranger.sign("ACCEPT", { contractId }))).toBe("UNKNOWN_KEY");
    expect(code(stranger.sign("ACCEPT", { contractId }, { from: net.bots.Proof.id }))).toBe("UNKNOWN_KEY");
    expect(net.lastEvent()?.actorId).toBe("unverified");
    expect(net.bots.Proof.trust).toBe(50);
    expect(code(accept())).toBe("OK");
  });

  test("4 signature", () => {
    expect(code({ ...accept(), body: { contractId: "changed" } })).toBe("BAD_SIGNATURE");
    // Shade signs, but says the key is Ada's.
    expect(code(net.bots.Proof.sign("ACCEPT", { contractId }, { keyId: net.bots.Ada.id }))).toBe(
      "BAD_SIGNATURE",
    );
    expect(net.lastEvent()?.actorId).toBe("unverified");
    expect(net.counts().trust).toBe(0);
    expect(code(accept())).toBe("OK");
  });

  test("5 identity: the liar is punished once per message, the victim never", () => {
    const { Quill, Proof } = net.bots;
    const lie = Quill.sign("ACCEPT", { contractId }, { from: Proof.id });
    expect(code(lie)).toBe("IDENTITY_MISMATCH");
    expect(code(lie)).toBe("IDENTITY_MISMATCH");
    expect([Quill.trust, Proof.trust]).toEqual([20, 50]);
    expect(Quill.send("ACCEPT", { contractId })).toMatchObject({ reasonCode: "AGENT_QUARANTINED" });
    expect(code(accept())).toBe("OK");
  });

  test("6 age", () => {
    const at = (ms: number) => ({ at: new Date(net.time + ms).toISOString() });
    const { Ada } = net.bots;
    expect(code(Ada.sign("ACCEPT", { contractId }, at(-2 * MINUTE - 1)))).toBe("STALE");
    expect(code(Ada.sign("ACCEPT", { contractId }, at(2 * MINUTE + 1)))).toBe("STALE");
    expect(code(Ada.sign("ACCEPT", { contractId }, at(-2 * MINUTE)))).toBe("OK");
  });

  test.each([
    "",
    "soon",
    "2026-13-01T00:00:00Z",
    "2026-02-30T12:00:00Z",
    "2026-12-27",
    "NaN",
  ])("6 a date like %j is refused and never counts as fresh", (at) => {
    expect(code(net.bots.Ada.sign("ACCEPT", { contractId }, { at }))).toBe("BAD_SHAPE");
    expect(net.contract(contractId)?.status).toBe("OFFERED");
    // The age check is safe by itself too, in case the shape check is ever loosened.
    expect(isFresh(at, net.time)).toBe(false);
    expect(isFresh(at, Number.NaN)).toBe(false);
  });

  test("7 replay", () => {
    const message = accept();
    expect(code(message)).toBe("OK");
    expect(code(message)).toBe("REPLAY");
    expect(net.bots.Ada.trust).toBe(50);
  });

  test("8 active is covered in control.test.ts, and 9 permission", () => {
    const { Ada, Quill } = net.bots;
    expect(Quill.send("GET_DATA", { contractId })).toMatchObject({ reasonCode: "NOT_PERMITTED" });
    expect(Quill.send("DISCOVER", { contractId, skill: "check_practice" })).toMatchObject({
      reasonCode: "NOT_PERMITTED",
    });
    Ada.ok("ACCEPT", { contractId });
    expect(Ada.send("GET_DATA", { contractId }).ok).toBe(true);
  });

  test("10 action", () => {
    const { Ada, Quill } = net.bots;
    expect(Ada.send("SUBMIT", { contractId, output: diagnosis("addBoth") })).toMatchObject({
      reasonCode: "BAD_STATE",
    });
    expect(Quill.send("ACCEPT", { contractId })).toMatchObject({ reasonCode: "NO_CONTRACT" });
    expect(Ada.send("ACCEPT", { contractId }).ok).toBe(true);
    expect(Ada.send("ACCEPT", { contractId })).toMatchObject({ reasonCode: "BAD_STATE" });
  });
});

describe("saving", () => {
  const breakWhen = (table: string, when = "1") =>
    net.hub.db.$client.exec(
      `create trigger boom before insert on ${table} when ${when} begin select raise(abort, 'boom'); end`,
    );
  const repair = () => net.hub.db.$client.exec("drop trigger boom");

  test.each([
    ["the action", "data_access", "1"],
    ["the log", "events", "new.action = 'GET_DATA'"],
  ])("a crash in %s saves nothing, and the same message works later", (_, table, when) => {
    net.bots.Ada.ok("ACCEPT", { contractId });
    const message = net.bots.Ada.sign("GET_DATA", {
      contractId,
      permit: net.bots.Ada.permits.get(contractId),
    });
    const before = net.counts();
    const reads = () => net.hub.db.$client.prepare("select count(*) as n from data_access").get();
    breakWhen(table, when);
    expect(() => deliver(message)).toThrow("boom");
    expect(net.counts()).toEqual(before);
    expect(reads()).toEqual({ n: 0 });
    repair();
    expect(code(message)).toBe("OK");
    expect(net.counts()).toEqual({ ...before, messages: before.messages + 1, events: before.events + 1 });
  });

  test("a refused action is logged and uses its ID, but changes nothing else", () => {
    const message = net.bots.Ada.sign("SUBMIT", { contractId, output: {} });
    const before = net.counts();
    expect(code(message)).toBe("BAD_STATE");
    expect(net.counts()).toEqual({ ...before, messages: before.messages + 1, events: before.events + 1 });
    expect(code(message)).toBe("REPLAY");
  });

  test("a bad signature does not use up the real message's ID", () => {
    const real = accept();
    expect(code({ ...real, body: { contractId: "changed" } })).toBe("BAD_SIGNATURE");
    expect(code({ ...real, sig: "AAAA" })).toBe("BAD_SIGNATURE");
    expect(code(real)).toBe("OK");
  });

  test("another agent cannot use up the ID either", () => {
    const real = accept();
    expect(code(net.bots.Quill.sign("ACCEPT", { contractId }, { id: real.id }))).toBe("NO_CONTRACT");
    expect(code(real)).toBe("OK");
  });

  test("history cannot be edited", () => {
    const { $client } = net.hub.db;
    expect(() => $client.exec("delete from events")).toThrow("append-only");
    expect(() => $client.exec("update events set result = 'done'")).toThrow("append-only");
  });
});

describe("joining", () => {
  const join = (name: string, invite: string, skills: string[]) => {
    const bot = new Bot(net);
    const reply = bot.send("REGISTER", {
      publicKey: bot.publicKey,
      invite,
      displayName: name,
      skills,
      about: "",
    });
    return reply.ok ? "OK" : reply.reasonCode;
  };
  const riverbend = "invite: Riverbend Tutors";

  test("needs a real invite, an allowed skill and a clear name", () => {
    expect(join("Nova", "guess", ["write_practice"])).toBe("BAD_INVITE");
    expect(join("Nova", riverbend, ["diagnose"])).toBe("NOT_PERMITTED");
    expect(join("Pr00f", riverbend, ["write_practice"])).toBe("NAME_TOO_SIMILAR");
    expect(join("Nova", riverbend, ["write_practice"])).toBe("OK");
  });

  test("an owner may have three agents", () => {
    // Quill is Riverbend's first.
    expect(["Nova", "Vega", "Lyra"].map((name) => join(name, riverbend, ["write_practice"]))).toEqual([
      "OK",
      "OK",
      "OWNER_LIMIT",
    ]);
  });

  const p256 = generateKeyPairSync("ec", { namedCurve: "P-256" }).publicKey;
  const x25519 = generateKeyPairSync("x25519").publicKey;
  test.each([
    ["empty", ""],
    ["junk", "not a key at all"],
    ["a P-256 key", writePublicKey(p256)],
    ["an X25519 key", writePublicKey(x25519)],
  ])("a public key that is %s is refused and logged, not a crash", (_, publicKey) => {
    const bot = new Bot(net);
    const before = net.counts();
    const body = { publicKey, invite: riverbend, displayName: "Nova", skills: ["write_practice"], about: "" };
    expect(bot.send("REGISTER", body)).toMatchObject({ reasonCode: "UNKNOWN_KEY" });
    expect(net.lastEvent()).toMatchObject({ actorId: "unverified", action: "REGISTER", result: "refused" });
    expect(net.counts()).toEqual({ ...before, events: before.events + 1 });
  });

  test("cannot use someone else's public key or a random ID", () => {
    const bot = new Bot(net);
    const body = {
      publicKey: net.bots.Ada.publicKey,
      invite: riverbend,
      displayName: "Nova",
      skills: ["write_practice"],
      about: "",
    };
    expect(bot.send("REGISTER", body)).toMatchObject({ reasonCode: "UNKNOWN_KEY" });
    expect(bot.send("REGISTER", body, { from: net.bots.Ada.id, keyId: net.bots.Ada.id })).toMatchObject({
      reasonCode: "BAD_SIGNATURE",
    });
    expect(
      bot.send("REGISTER", { ...body, publicKey: bot.publicKey }, { keyId: randomUUID() }),
    ).toMatchObject({ reasonCode: "UNKNOWN_KEY" });
  });
});
