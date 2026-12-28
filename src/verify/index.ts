import { readFileSync } from "node:fs";
import { checkProof, type Proof } from "../core/chain";

// Usage: npm run verify -- homeroom-proof.json
// Checks a downloaded record. It needs no network, no key and no running app.

const [file] = process.argv.slice(2);
if (!file) {
  console.error("Give the file to check: npm run verify -- homeroom-proof.json");
  process.exit(1);
}
try {
  const proof = JSON.parse(readFileSync(file, "utf8")) as Proof;
  const checks = checkProof(proof);
  for (const { name, ok, found } of checks) console.log(`${ok ? "PASSED" : "FAILED"}  ${name}: ${found}`);
  console.log(`\nLast fingerprint: ${proof.seal.lastHash}`);
  console.log("If you saved an earlier copy, its last fingerprint must also appear in this one.");
  if (checks.some((check) => !check.ok)) process.exitCode = 1;
} catch {
  console.error("This file is not a Homeroom proof.");
  process.exitCode = 1;
}
