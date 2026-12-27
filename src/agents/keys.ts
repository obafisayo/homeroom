import { createPrivateKey, generateKeyPairSync, type KeyObject } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const KEY_FOLDER = join("data", "keys");

/** Loads one visitor's private keys, making any that are missing. Hub code never reads this file. */
export function loadKeys(visitor: string, names: string[], folder = KEY_FOLDER): Record<string, KeyObject> {
  // The visitor name becomes a file name, so it must not be able to point anywhere else.
  if (!/^[a-z0-9-]{1,64}$/.test(visitor)) throw new Error("Not a valid visitor name");
  const file = join(folder, `${visitor}.json`);
  const saved: Record<string, string> = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const missing = names.filter((name) => !saved[name]);
  for (const name of missing) {
    const { privateKey } = generateKeyPairSync("ed25519");
    saved[name] = privateKey.export({ format: "der", type: "pkcs8" }).toString("base64url");
  }
  if (missing.length > 0) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(file, JSON.stringify(saved), { mode: 0o600 });
  }
  const read = (text: string) =>
    createPrivateKey({ key: Buffer.from(text, "base64url"), format: "der", type: "pkcs8" });
  return Object.fromEntries(names.map((name) => [name, read(saved[name])]));
}
