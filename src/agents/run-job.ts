import { existsSync } from "node:fs";
import { ATTACKS } from "../attacks/list";
import { printResult } from "../attacks/report";
import { sameValue } from "../core/fraction";
import type { PracticeQuestion } from "../core/items";
import type { Reading } from "../core/readings";
import { type Rule, showWorking, workingAsText } from "../core/rule";
import type { Diagnosis } from "../core/schemas";
import { readyAsks } from "../core/talk";
import { disagreements } from "../hub/checking";
import { pause } from "../hub/control";
import { hiddenTest, jobSummary } from "../hub/progress";
import { CAST, GUESTS, openNetwork, welcomeOwner } from "../hub/seed";
import { askAgent } from "../hub/talk";
import { loadKeys } from "./keys";
import { AiError, type Llm, llmFromEnv } from "./llm";
import { answerTeacher } from "./talk";
import { type ClassChoice, joinTeam, RECORDED_CLASSES, runJob, type Team } from "./team";

// Usage: npm run demo            the first class
//        npm run demo -- 3       class 3 of 5
//        npm run record          all 5 classes and all attacks, saving every AI response

/** The Writer's own feedback is not shown, because no code can check it. */
function printQuestion(question: PracticeQuestion, rule: Rule, index: number): void {
  const { story, options, answerIndex } = question;
  const working = showWorking(rule, question);
  console.log(`\n${index + 1}. ${story}`);
  options.forEach((option, i) => {
    const mistake = working && sameValue(option, working.answer);
    const note =
      i === answerIndex ? "  (right)" : mistake ? `  class's mistake: ${workingAsText(working)}` : "";
    console.log(`   ${"ABCD"[i]}. ${option.n}/${option.d}${note}`);
  });
}

const showSum = (sum: Reading) => (sum ? `${sum.a}/${sum.b} ${sum.op} ${sum.c}/${sum.d}` : "unclear");

/** Reserves lead once they are trusted more, so each mix of Writer and Checker needs saved answers. */
const MIXES: Setup[] = [
  { away: ["Quill"] },
  { away: ["Proof"] },
  { away: ["Quill", "Proof"] },
  { guests: ["Fern", "Rook"], ask: true },
  { guests: ["Fern"] },
  { guests: ["Fern"], away: ["Proof"] },
  { guests: ["Rook"] },
  { guests: ["Rook"], away: ["Quill"] },
];

/** Asks every ready-made question about a finished job, so each has a saved answer. */
async function askAll(team: Team, jobId: string): Promise<void> {
  for (const { contractId, skill, output } of jobSummary(team.hub, jobId)) {
    if (!output) continue;
    const count = skill === "write_practice" ? (output as { questions: unknown[] }).questions.length : 0;
    for (const ready of readyAsks(skill, count)) {
      const open = askAgent(team.hub, contractId, ready);
      const member = team.members.get(open.agentId);
      if (member) await answerTeacher(member, open).catch((error) => console.log(String(error)));
    }
  }
}

type Setup = { away?: string[]; guests?: string[]; ask?: boolean };

async function runClass(llm: Llm, choice: ClassChoice, setup: Setup = {}): Promise<boolean> {
  const { away = [], guests = [], ask = false } = setup;
  console.log(`\n=== Class ${choice.classSeed}: 30 students, 12 questions ===`);
  if (guests.length > 0) console.log(`With newcomers ${guests.join(" and ")}`);
  if (away.length > 0) console.log(`Without ${away.join(" and ")}`);
  console.log(llm.mode === "replay" ? "Recorded AI responses\n" : `Real AI calls (${llm.mode} mode)\n`);
  const hub = openNetwork(":memory:");
  const invited = GUESTS.filter((guest) => guests.includes(guest.displayName));
  const keys = loadKeys(
    "demo",
    [...CAST, ...invited].map((member) => member.displayName),
  );
  const say = (name: string, text: string) => console.log(`${name.padEnd(8)} ${text}`);
  const team = await joinTeam({ hub, keys, llm, say });
  if (invited.length > 0) {
    // A guest gets its trial job only if it joins after others have passed work, so do one job first.
    await runJob(team, choice);
    for (const guest of invited) welcomeOwner(hub, guest);
    const joined = await joinTeam({ hub, keys, llm, say, cast: invited });
    for (const [id, member] of joined.members) team.members.set(id, member);
  }
  for (const [id, { name }] of team.members) if (away.includes(name)) pause(hub, id, "Trying the reserve");
  const before = llm.calls;
  const { jobId, status } = await runJob(team, choice);
  if (ask) await askAll(team, jobId);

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
  for (const { checker, story, sum, reading } of disagreements(hub, jobId))
    console.log(`\n${checker} read ${showSum(reading)}, but it was written as ${showSum(sum)}:\n  ${story}`);
  const written = work.find((c) => c.skill === "write_practice" && c.status === "PASSED");
  if (written) {
    const { rule } = lead.output as Diagnosis;
    const { questions } = written.output as { questions: PracticeQuestion[] };
    questions.forEach((question, index) => {
      printQuestion(question, rule, index);
    });
  }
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
  if (record) process.on("exit", () => console.log(`Real AI calls this run: ${llm.calls}`));
  let ready = 0;
  const classes = record ? RECORDED_CLASSES : [chosen];
  for (const choice of classes) if (await runClass(llm, choice, { ask: record })) ready++;
  if (record) {
    for (const choice of classes)
      for (const setup of MIXES)
        if (!(await runClass(llm, choice, setup))) console.log(`NOT FINISHED: ${JSON.stringify(setup)}`);
    // The attacks use AI too. Anything already asked above is reused, not asked again.
    for (const run of Object.values(ATTACKS)) printResult(await run(llm));
    console.log(`\n${ready} of ${classes.length} classes finished.`);
  }
  if (ready < classes.length) process.exitCode = 1;
}

main().catch((error) => {
  // A known problem gets a plain message. Anything else is a bug, so show where it happened.
  console.error(error instanceof AiError ? `\n${error.message}` : error);
  if (process.argv.includes("--record")) console.error("Saved answers are kept. Run it again to carry on.");
  process.exitCode = 1;
});
