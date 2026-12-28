import { and, asc, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { hiddenQuestions, makeClassroom, visibleQuestions } from "../core/classroom";
import { matches, measureCoverage, needsPractice, sameEverywhere } from "../core/evidence";
import { type Fraction, sameValue } from "../core/fraction";
import type { PracticeQuestion } from "../core/items";
import { leftovers } from "../core/leftovers";
import { type Op, type Question, type RuleName, rightAnswer } from "../core/questions";
import { findRival, SIMPLE_RULES, tieBreaker } from "../core/rivals";
import { type Rule, showWorking } from "../core/rule";
import type { Diagnosis } from "../core/schemas";
import { contractsOfJob } from "./contracts";
import { type Contract, events, type Hub, type Job, jobs, students } from "./db";
import { loadClass } from "./jobs";
import { isStopped } from "./log";
import { hiddenTest, nextStep } from "./progress";
import { talkAbout } from "./talk";
import { nameOf, teamOf } from "./view-team";

// The teacher's own view of the network. Agents never receive any of this.

type Row = { realName: string; answers: Record<string, Fraction> };
type Kind = "right" | "mistake" | "other";

/** The class as the teacher sees it. Until a rule has passed, `rule` is null and nothing is marked. */
function classTable(questions: Question[], rows: Row[], rule: Rule | null) {
  const hidden = new Set(hiddenQuestions(questions).map((q) => q.id));
  const kindOf = (q: Question, given: Fraction): Kind =>
    sameValue(given, rightAnswer(q)) ? "right" : rule && matches(rule, q, given) ? "mistake" : "other";
  return {
    questions: questions.map((q) => ({ ...q, right: rightAnswer(q), hidden: hidden.has(q.id) })),
    rows: rows.map(({ answers }, index) => ({
      label: labelOf(index),
      answers: questions.map((q) => ({ ...answers[q.id], kind: kindOf(q, answers[q.id]) })),
    })),
  };
}

/** A class before any job, so the teacher can look at it first. */
export function previewClass(classSeed: number, ruleName: RuleName) {
  const { questions, students: rows } = makeClassroom(classSeed, ruleName);
  return classTable(questions, rows, null);
}

const labelOf = (index: number) => `Student ${String(index + 1).padStart(2, "0")}`;

/** What the passed rule leaves open: another rule that also fits, and the answers it does not predict. */
function doubtsAbout(rule: Rule, questions: Question[], rows: Row[]) {
  const answers = rows.map((row) => row.answers);
  const op = questions[0].op;
  const rival = findRival(rule, op, questions, hiddenQuestions(questions), answers);
  const hidden = new Set(hiddenQuestions(questions).map((q) => q.id));
  const left = leftovers(rule, questions, answers);
  const unexplained = left.filter((item) => item.kind === "unexplained");
  return {
    formulasTried: SIMPLE_RULES.length,
    rival: rival && {
      ...rival,
      /** The passed rule's own count over the same answers, so the two can be compared. */
      passedMatched: measureCoverage(rule, questions, answers).matched,
      tieBreaker: tieBreaker(rule, rival.rule, op),
      /** Answers the passed rule cannot explain and this one can. */
      explainsLeftovers: unexplained.filter(({ questionId, given }) => {
        const question = questions.find((q) => q.id === questionId);
        return question && matches(rival.rule, question, given);
      }).length,
    },
    leftovers: left.map(({ row, questionId, ...rest }) => ({
      ...rest,
      student: labelOf(row),
      question: questions.findIndex((q) => q.id === questionId) + 1,
      hidden: hidden.has(questionId),
    })),
  };
}

type Doubts = ReturnType<typeof doubtsAbout>;
const doubtsByHub = new WeakMap<Hub, Map<string, Doubts>>();

/** The screen asks twice a second. A passed rule and its class never change, so this is worked out once. */
function savedDoubts(hub: Hub, leadId: string, work: () => Doubts): Doubts {
  const saved = doubtsByHub.get(hub) ?? new Map<string, Doubts>();
  doubtsByHub.set(hub, saved);
  const doubts = saved.get(leadId) ?? work();
  saved.set(leadId, doubts);
  return doubts;
}

/** The passed rule, worked through on the easiest quiz question. */
function mistakeOf(hub: Hub, lead: Contract, questions: Question[], rows: Row[]) {
  const { rule, explanation } = lead.output as Diagnosis;
  const size = ({ a, b, c, d }: Question) => a + b + c + d;
  const easiest = (from: Question[]) =>
    from.filter((q) => showWorking(rule, q)).sort((x, y) => size(x) - size(y))[0];
  const example = easiest(visibleQuestions(questions)) ?? easiest(questions);
  return {
    rule,
    explanation,
    /** Counted by running the passed rule, never from how the class was made. */
    studentCount: rows.filter((row) => needsPractice(rule, questions, row.answers)).length,
    example: { question: example, right: rightAnswer(example), working: showWorking(rule, example) },
    test: hiddenTest(hub, lead.id),
    ...savedDoubts(hub, lead.id, () => doubtsAbout(rule, questions, rows)),
  };
}

/** The Writer's feedback is left out, because no code can check it. */
const showQuestion = (question: PracticeQuestion, rule: Rule) => {
  const { id, a, b, op, c, d, story, options, answerIndex } = question;
  const working = showWorking(rule, question);
  return {
    ...{ id, a, b, op, c, d, story },
    options: options.map(({ n, d: bottom }, index) => ({
      n,
      d: bottom,
      right: index === answerIndex,
      working: working && sameValue({ n, d: bottom }, working.answer) ? working : null,
    })),
  };
};

/** Whether the teacher may approve, and if not, what is still missing. */
export function approval(hub: Hub, job: Job): { allowed: boolean; waitingFor: string } {
  const all = contractsOfJob(hub, job.id);
  const who = (skill: Contract["skill"]) => {
    const contract = all.findLast((c) => c.skill === skill && ["OFFERED", "ACCEPTED"].includes(c.status));
    return contract ? nameOf(hub, contract.workerId) : null;
  };
  const no = (waitingFor: string) => ({ allowed: false, waitingFor });
  if (job.status === "ready") return { allowed: true, waitingFor: "" };
  if (job.status === "approved") return no("Already approved");
  if (job.status === "needs_human")
    return no("The Checkers disagree about a story, so these cannot be approved");
  if (job.status !== "open") return no("This job ended before the questions were checked");
  if (!all.some((c) => c.skill === "diagnose" && c.status === "PASSED"))
    return no("Waiting for the mistake to be found");
  if (all.some((c) => c.skill === "write_practice" && c.status === "SUBMITTED"))
    return no(`Waiting for ${who("check_practice") ?? "a Checker"} to read every story`);
  return no(`Waiting for ${who("write_practice") ?? "a Writer"} to write the questions`);
}

/** What a new class really did, beside what the agent found. Shown to the teacher once the finding is settled. */
function truthOf({ mistake, status }: Job, found: Rule | null) {
  if (!mistake || (status === "open" && !found)) return null;
  const { top, bottom, op, by } = mistake;
  const rule = { top, bottom };
  return { rule, op, by, same: found !== null && sameEverywhere(rule, found, op) };
}

const latestJob = (hub: Hub): Job | undefined =>
  hub.db
    .select()
    .from(jobs)
    .where(isNull(jobs.task))
    .orderBy(desc(jobs.createdAt), desc(jobs.id))
    .limit(1)
    .get();

function jobView(hub: Hub, job: Job) {
  const all = contractsOfJob(hub, job.id);
  const { op, questions } = loadClass(hub, job);
  const rows = hub.db.select().from(students).where(eq(students.jobId, job.id)).all();
  const lead = all.find((c) => c.skill === "diagnose" && c.status === "PASSED");
  const rule = lead ? (lead.output as Diagnosis).rule : null;
  const written = all.findLast(
    (c) => c.skill === "write_practice" && ["SUBMITTED", "PASSED"].includes(c.status),
  );
  const practice = written ? (written.output as { questions: PracticeQuestion[] }).questions : [];
  const step = nextStep(hub, job.id);
  const working = all.find((c) => c.status === "OFFERED" || c.status === "ACCEPTED");
  const group = rule ? rows.filter((row) => needsPractice(rule, questions, row.answers)) : [];
  return {
    id: job.id,
    classNumber: job.classSeed,
    op: op as Op,
    status: job.status,
    team: teamOf(hub, job.id),
    workingNow: working ? { name: nameOf(hub, working.workerId), skill: working.skill } : null,
    hiring: step.kind === "hire" ? { name: nameOf(hub, step.leadWorkerId), skill: step.skill } : null,
    table: classTable(questions, rows, rule),
    isNew: job.mistake !== null,
    truth: truthOf(job, rule),
    mistake: lead ? mistakeOf(hub, lead, questions, rows) : null,
    talk: talkAbout(hub, job.id),
    practice: rule ? practice.map((question) => showQuestion(question, rule)) : [],
    approval: approval(hub, job),
    // Real names, and only once the teacher has approved.
    practiceGroup: job.status === "approved" ? group.map((row) => row.realName).sort() : null,
  };
}

/** The last stop, and any note added after it. */
function stopInfo(hub: Hub) {
  if (!isStopped(hub)) return null;
  const about = hub.db
    .select()
    .from(events)
    .where(and(inArray(events.action, ["STOP_ALL", "STOP_NOTE"]), eq(events.result, "done")))
    .orderBy(asc(events.seq))
    .all();
  const stop = about.findLast((event) => event.action === "STOP_ALL");
  const note = about.findLast((event) => event.action === "STOP_NOTE" && event.seq > (stop?.seq ?? 0));
  return { at: stop?.at ?? 0, reason: stop?.reason ?? "", note: note?.reason ?? null };
}

const EVENT_LIMIT = 200;

const findJob = (hub: Hub, id: string) =>
  hub.db
    .select()
    .from(jobs)
    .where(and(eq(jobs.id, id), isNull(jobs.task)))
    .get();

/** The newest job, unless the teacher picked another card on the board. */
export function teacherView(hub: Hub, after: number | null, jobId: string | null = null) {
  const job = (jobId && findJob(hub, jobId)) || latestJob(hub);
  const log =
    after === null
      ? []
      : hub.db
          .select()
          .from(events)
          .where(gt(events.seq, after))
          .orderBy(asc(events.seq))
          .limit(EVENT_LIMIT)
          .all();
  return {
    stopped: stopInfo(hub),
    job: job ? jobView(hub, job) : null,
    events: log.map(({ seq, at, actorId, action, reason, result, reasonCode }) => ({
      ...{ seq, at, action, reason, result, reasonCode },
      actor: nameOf(hub, actorId),
    })),
  };
}
export type TeacherView = ReturnType<typeof teacherView>;
export type JobView = NonNullable<TeacherView["job"]>;
export type ClassTable = ReturnType<typeof previewClass>;
