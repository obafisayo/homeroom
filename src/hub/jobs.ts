import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { type Answers, makeClassroom } from "../core/classroom";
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

type NewJob = { teacherName: string; classSeed: number; ruleName: RuleName; requested?: string[] };

/** The teacher starts a job. The Diagnoser comes from discovery, unless the teacher asked for one by name. */
export function postJob(hub: Hub, input: NewJob) {
  return hub.db.transaction(() => {
    if (isStopped(hub)) throw new Refusal("NETWORK_STOPPED", "The network is stopped");
    const jobId = randomUUID();
    hub.db
      .insert(jobs)
      .values({ id: jobId, ...input, status: "open", createdAt: hub.now() })
      .run();
    const classroom = makeClassroom(input.classSeed, input.ruleName);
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
