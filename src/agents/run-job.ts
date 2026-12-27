import { existsSync } from "node:fs";
import type { PracticeQuestion } from "../core/items";
import type { Diagnosis } from "../core/schemas";
import { hiddenTest, jobSummary } from "../hub/progress";
import { CAST, openNetwork } from "../hub/seed";
import { loadKeys } from "./keys";
import { AiError, type Llm, llmFromEnv } from "./llm";
import { type ClassChoice, joinTeam, RECORDED_CLASSES, runJob } from "./team";

// Usage: npm run demo            the first class
//        npm run demo -- 3       class 3 of 5
//        npm run record          all 5 classes, saving every AI response

function printQuestion({ story, options, answerIndex }: PracticeQuestion, index: number): void {
  console.log(`\n${index + 1}. ${story}`);
  options.forEach(({ n, d, why }, i) => {
    console.log(`   ${"ABCD"[i]}. ${n}/${d}${i === answerIndex ? "  (right)" : ""}  ${why}`);
  });
}

async function runClass(llm: Llm, choice: ClassChoice): Promise<boolean> {
  console.log(`\n=== Class ${choice.classSeed}: 30 students, 12 questions ===`);
  console.log(llm.mode === "replay" ? "Recorded AI responses\n" : `Real AI calls (${llm.mode} mode)\n`);
  const hub = openNetwork(":memory:");
  const keys = loadKeys(
    "demo",
    CAST.map((member) => member.displayName),
  );
  const say = (name: string, text: string) => console.log(`${name.padEnd(8)} ${text}`);
  const team = await joinTeam({ hub, keys, llm, say });
  const before = llm.calls;
  const { jobId, status } = await runJob(team, choice);

  console.log("\nWhat the hub decided");
  const work = jobSummary(hub, jobId);
  for (const { worker, skill, status: result, reasonCode, trust } of work) {
    const why = reasonCode ? ` (${reasonCode})` : "";
    console.log(`  ${worker.padEnd(8)} ${skill.padEnd(15)} ${result}${why}, trust now ${trust}`);
  }
  const [lead] = work;
  const test = hiddenTest(hub, lead.contractId);
  if (test) {
    const { rule, explanation } = lead.output as Diagnosis;
    console.log(`\nRule: top = ${rule.top}, bottom = ${rule.bottom}\n  ${explanation}`);
    console.log(`Hidden answers explained: ${test.matched} of ${test.wrong} (${test.coverage.toFixed(2)})`);
  }
  const written = work.find((c) => c.skill === "write_practice" && c.status === "PASSED");
  if (written) (written.output as { questions: PracticeQuestion[] }).questions.forEach(printQuestion);
  console.log(`\nJob: ${status}. Real AI calls: ${llm.calls - before}`);
  return status === "ready";
}

async function main(): Promise<void> {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const args = process.argv.slice(2);
  const record = args.includes("--record");
  const number = args.find((arg) => !arg.startsWith("--")) ?? "1";
  const chosen = RECORDED_CLASSES.find((choice) => String(choice.classSeed) === number);
  if (!chosen) throw new AiError(`Choose a class from 1 to ${RECORDED_CLASSES.length}`);
  const llm = llmFromEnv(process.env, record);
  let ready = 0;
  const classes = record ? RECORDED_CLASSES : [chosen];
  for (const choice of classes) if (await runClass(llm, choice)) ready++;
  if (record) console.log(`\n${ready} of ${classes.length} classes finished. Real AI calls: ${llm.calls}`);
  if (ready < classes.length) process.exitCode = 1;
}

main().catch((error) => {
  // A known problem gets a plain message. Anything else is a bug, so show where it happened.
  console.error(error instanceof AiError ? `\n${error.message}` : error);
  process.exitCode = 1;
});
