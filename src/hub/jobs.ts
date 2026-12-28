import { randomUUID } from "node:crypto";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { type Answers, hiddenQuestions, makeClassroom } from "../core/classroom";
import type { Fraction } from "../core/fraction";
import type { SecretMistake } from "../core/new-class";
import { type Op, type Question, type RuleName, TABLE_RULES } from "../core/questions";
import { createContract, TEACHER } from "./contracts";
import { type Hub, type Job, type JobStatus, jobs, students } from "./db";
import { discover } from "./discovery";
import { isStopped, logDone, Refusal } from "./log";

export type ClassData = { op: Op; questions: Question[]; rows: Answers[] };

export function getJob(hub: Hub, jobId: string): Job {
  const job = hub.db.select().from(jobs).where(eq(jobs.id, jobId)).get();
  if (!job) throw new Refusal("NO_JOB", "There is no such job");
  return job;
}

/** The newest job on a new class with this number. */
export const newClassNumbered = (hub: Hub, classSeed: number): Job | undefined =>
  hub.db
    .select()
    .from(jobs)
    .where(and(eq(jobs.classSeed, classSeed), isNotNull(jobs.mistake)))
    .orderBy(desc(jobs.createdAt))
    .limit(1)
    .get();

export function setJobStatus(hub: Hub, jobId: string, status: JobStatus): void {
  hub.db.update(jobs).set({ status }).where(eq(jobs.id, jobId)).run();
}

/** All 12 questions and every answer, without names. HUB ONLY: it includes the hidden questions. */
export function loadClass(hub: Hub, job: Job): ClassData {
  const { questions } = makeClassroom(job.classSeed, job.ruleName);
  const rows = hub.db.select().from(students).where(eq(students.jobId, job.id)).all();
  return {
    op: TABLE_RULES[job.ruleName].op,
    questions,
    rows: rows.map((row) => row.answers),
  };
}

/** How the teacher shaped this class, if they did. Its work then changes no trust, or they could score an agent. */
export const shapedByTeacher = ({ edited, mistake, photo }: Job): "edited" | "mistake" | "photo" | null =>
  edited > 0 ? "edited" : mistake?.by === "teacher" ? "mistake" : photo ? "photo" : null;

/** One answer the teacher changed. The student is a position in the class table, never a name. */
export type AnswerEdit = { student: number; question: string; answer: Fraction };
type NewJob = {
  teacherName: string;
  classSeed: number;
  ruleName: RuleName;
  edits?: AnswerEdit[];
  mistake?: SecretMistake;
};

/** Only questions 9 to 12 can change. Agents see the others, so changing those would change the task itself. */
function editedClass({ classSeed, ruleName, mistake, edits = [] }: NewJob) {
  const classroom = makeClassroom(classSeed, ruleName, mistake);
  const open = new Set(hiddenQuestions(classroom.questions).map((q) => q.id));
  for (const { student, question, answer } of edits) {
    const row = classroom.students[student];
    if (!row || !open.has(question))
      throw new Refusal("BAD_EDIT", "Only answers to questions 9 to 12 can change");
    row.answers[question] = answer;
  }
  return classroom;
}

/** The teacher starts a job. The Diagnoser comes from discovery, so no person chooses. */
export function postJob(hub: Hub, input: NewJob) {
  return hub.db.transaction(() => {
    if (isStopped(hub)) throw new Refusal("NETWORK_STOPPED", "The network is stopped");
    const classroom = editedClass(input);
    const { teacherName, classSeed, ruleName, mistake = null, edits = [] } = input;
    const jobId = randomUUID();
    hub.db
      .insert(jobs)
      .values({
        ...{ id: jobId, teacherName, classSeed, ruleName, mistake, edited: edits.length },
        ...{ status: "open" as const, createdAt: hub.now() },
      })
      .run();
    for (const { realName, answers } of classroom.students) {
      hub.db.insert(students).values({ id: randomUUID(), jobId, realName, answers }).run();
    }
    const found = discover(hub, {
      skill: "diagnose",
      jobId,
      excludeOwners: [],
    });
    const [best] = found.ranked;
    if (!best) throw new Refusal("NO_AGENT", "No agent can take this job");
    const contract = createContract(hub, {
      jobId,
      requesterId: TEACHER,
      workerId: best.agentId,
      skill: "diagnose",
    });
    logDone(hub, {
      actorId: TEACHER,
      action: "POST_JOB",
      contractId: contract.id,
      reason: `${best.displayName} ranked first for diagnose`,
      detail: found,
    });
    return { jobId, contractId: contract.id };
  });
}
