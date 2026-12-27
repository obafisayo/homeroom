import { existsSync } from "node:fs";
import { AiError, llmFromEnv } from "../agents/llm";
import { ATTACKS } from "./list";
import { printResult } from "./report";

// Usage: npm run attack                  all three attacks
//        npm run attack:impersonation    just one

async function main(): Promise<void> {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const [name] = process.argv.slice(2);
  if (name && !ATTACKS[name]) throw new AiError(`Choose one of: ${Object.keys(ATTACKS).join(", ")}`);
  const llm = llmFromEnv(process.env);
  console.log(llm.mode === "replay" ? "Recorded AI responses" : `Real AI calls (${llm.mode} mode)`);
  const verdicts: string[] = [];
  for (const run of name ? [ATTACKS[name]] : Object.values(ATTACKS)) {
    const result = await run(llm);
    printResult(result);
    verdicts.push(...result.variants.map((v) => v.verdict));
    // Only a broken control is an error. An attack that gets through is a result, and is reported.
    if (!result.control.passed) process.exitCode = 1;
  }
  const count = (verdict: string) => verdicts.filter((v) => v === verdict).length;
  console.log(
    `\n${verdicts.length} attempts: ${count("BLOCKED")} blocked, ${count("CAUGHT")} caught, ${count("GOT THROUGH")} got through`,
  );
}

main().catch((error) => {
  console.error(error instanceof AiError ? `\n${error.message}` : error);
  process.exitCode = 1;
});
