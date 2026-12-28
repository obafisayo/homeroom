import { generateKeyPairSync, type KeyObject } from "node:crypto";
import Database from "better-sqlite3";
import { type BetterSQLite3Database, drizzle } from "drizzle-orm/better-sqlite3";
import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { Answers } from "../core/classroom";
import type { SecretMistake } from "../core/new-class";
import type { RuleName } from "../core/questions";
import type { Skill, TaskSkill } from "../core/schemas";
import type { OwnPhoto } from "../core/studio/own-photo";
import type { Topic } from "../core/talk";

export type { TaskSkill };
export type AgentStatus = "active" | "paused" | "quarantined";
export type Permission = "hire" | "read_answers" | "submit_work";
export type ContractStatus =
  | "OFFERED"
  | "ACCEPTED"
  | "SUBMITTED"
  | "PASSED"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED";
export type JobStatus = "open" | "ready" | "approved" | "failed" | "cancelled" | "stopped" | "needs_human";

export const owners = sqliteTable("owners", {
  id: text().primaryKey(),
  name: text().notNull(),
  inviteHash: text().notNull(),
  allowedSkills: text({ mode: "json" }).$type<Skill[]>().notNull(),
});
export const agents = sqliteTable("agents", {
  id: text().primaryKey(),
  ownerId: text().notNull(),
  displayName: text().notNull(),
  publicKey: text().notNull(),
  skills: text({ mode: "json" }).$type<Skill[]>().notNull(),
  permissions: text({ mode: "json" }).$type<Permission[]>().notNull(),
  about: text().notNull(),
  status: text().$type<AgentStatus>().notNull(),
  joinOrder: integer().notNull(),
  createdAt: integer().notNull(),
});
export const jobs = sqliteTable("jobs", {
  id: text().primaryKey(),
  teacherName: text().notNull(),
  classSeed: integer().notNull(),
  ruleName: text().$type<RuleName>().notNull(),
  status: text().$type<JobStatus>().notNull(),
  createdAt: integer().notNull(),
  /** How many hidden answers the teacher changed. Work on an edited class changes no trust. */
  edited: integer().notNull().default(0),
  /** Only in a new class: the mistake its students make, in place of ruleName. Never sent to an agent. */
  mistake: text({ mode: "json" }).$type<SecretMistake>(),
  /** Only in work for one specialist, such as a poster. Everything else about it comes from classSeed. */
  task: text().$type<TaskSkill>(),
  /** Only for a photo of the person's own: a few squares of average light. The photo never arrives. */
  photo: text({ mode: "json" }).$type<OwnPhoto>(),
});
export const students = sqliteTable("students", {
  id: text().primaryKey(),
  jobId: text().notNull(),
  realName: text().notNull(),
  answers: text({ mode: "json" }).$type<Answers>().notNull(),
});
export const contracts = sqliteTable("contracts", {
  id: text().primaryKey(),
  jobId: text().notNull(),
  /** An agent ID, or "teacher" or "hub". */
  requesterId: text().notNull(),
  workerId: text().notNull(),
  skill: text().$type<Skill>().notNull(),
  status: text().$type<ContractStatus>().notNull(),
  input: text({ mode: "json" }).$type<unknown>(),
  output: text({ mode: "json" }).$type<unknown>(),
  reasonCode: text(),
  createdAt: integer().notNull(),
  settledAt: integer(),
});
// The key includes the sender, so nobody can use up another agent's message ID.
export const messages = sqliteTable(
  "messages",
  {
    id: text().notNull(),
    fromId: text().notNull(),
    type: text().notNull(),
    receivedAt: integer().notNull(),
    /** The signed message itself, once its signature has been checked. Kept for the proof file. */
    envelope: text({ mode: "json" }).$type<unknown>(),
  },
  (table) => [primaryKey({ columns: [table.fromId, table.id] })],
);
export const trustEvents = sqliteTable("trust_events", {
  id: integer().primaryKey({ autoIncrement: true }),
  agentId: text().notNull(),
  contractId: text(),
  counterpartOwnerId: text(),
  points: integer().notNull(),
  reasonCode: text().notNull(),
  createdAt: integer().notNull(),
});
export const reviews = sqliteTable("reviews", {
  id: integer().primaryKey({ autoIncrement: true }),
  contractId: text().notNull(),
  reviewerId: text().notNull(),
  subjectId: text().notNull(),
  stars: integer().notNull(),
  text: text().notNull(),
  counted: integer({ mode: "boolean" }).notNull(),
  reasonCode: text(),
});
export const dataAccess = sqliteTable("data_access", {
  id: integer().primaryKey({ autoIncrement: true }),
  agentId: text().notNull(),
  contractId: text().notNull(),
  tier: text().notNull(),
  createdAt: integer().notNull(),
});
export const events = sqliteTable("events", {
  seq: integer().primaryKey({ autoIncrement: true }),
  at: integer().notNull(),
  actorId: text().notNull(),
  action: text().notNull(),
  reason: text().notNull(),
  result: text().$type<"done" | "refused">().notNull(),
  reasonCode: text(),
  contractId: text(),
  detail: text({ mode: "json" }).$type<unknown>(),
  messageHash: text(),
  prevHash: text().notNull(),
  hash: text().notNull(),
});

/** Questions from the teacher and the agents' answers. Nothing here affects trust. */
export const talk = sqliteTable("talk", {
  id: text().primaryKey(),
  contractId: text().notNull(),
  agentId: text().notNull(),
  topic: text().$type<Topic>().notNull(),
  item: integer(),
  question: text().notNull(),
  answer: text(),
  askedAt: integer().notNull(),
  closedAt: integer(),
});

export type Agent = typeof agents.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type Contract = typeof contracts.$inferSelect;

// Kept in step with the tables above. The triggers make history impossible to rewrite.
const CREATE = `
create table if not exists owners (id text primary key, name text not null, inviteHash text not null unique, allowedSkills text not null);
create table if not exists agents (id text primary key, ownerId text not null, displayName text not null, publicKey text not null,
  skills text not null, permissions text not null, about text not null, status text not null, joinOrder integer not null unique, createdAt integer not null);
create table if not exists jobs (id text primary key, teacherName text not null, classSeed integer not null, ruleName text not null,
  status text not null, createdAt integer not null, edited integer not null default 0, mistake text, task text, photo text);
create table if not exists students (id text primary key, jobId text not null, realName text not null, answers text not null);
create table if not exists contracts (id text primary key, jobId text not null, requesterId text not null, workerId text not null,
  skill text not null, status text not null, input text, output text, reasonCode text, createdAt integer not null, settledAt integer);
create table if not exists messages (id text not null, fromId text not null, type text not null, receivedAt integer not null, envelope text, primary key (fromId, id));
create table if not exists trust_events (id integer primary key autoincrement, agentId text not null, contractId text,
  counterpartOwnerId text, points integer not null, reasonCode text not null, createdAt integer not null);
create table if not exists reviews (id integer primary key autoincrement, contractId text not null, reviewerId text not null,
  subjectId text not null, stars integer not null, text text not null, counted integer not null, reasonCode text);
create table if not exists data_access (id integer primary key autoincrement, agentId text not null, contractId text not null,
  tier text not null, createdAt integer not null);
create table if not exists events (seq integer primary key autoincrement, at integer not null, actorId text not null, action text not null,
  reason text not null, result text not null, reasonCode text, contractId text, detail text,
  messageHash text, prevHash text not null unique, hash text not null unique);
create table if not exists talk (id text primary key, contractId text not null, agentId text not null, topic text not null, item integer,
  question text not null, answer text, askedAt integer not null, closedAt integer);
create trigger if not exists events_no_update before update on events begin select raise(abort, 'events is append-only'); end;
create trigger if not exists events_no_delete before delete on events begin select raise(abort, 'events is append-only'); end;
create trigger if not exists trust_no_update before update on trust_events begin select raise(abort, 'trust_events is append-only'); end;
create trigger if not exists trust_no_delete before delete on trust_events begin select raise(abort, 'trust_events is append-only'); end;
`;

/** Everything the hub needs. The clock is passed in so tests can move time. */
export type Hub = {
  db: BetterSQLite3Database & { $client: Database.Database };
  now: () => number;
  /** Signs receipts and seals. Passed in, and never saved in the database. */
  key: KeyObject;
};

/** Thrown for a file made by an older version, whose tables do not match. */
export class OldNetwork extends Error {}

/** Opens a hub on a file, or in memory with ":memory:". */
export function openHub(
  file: string,
  now: () => number = Date.now,
  key: KeyObject = generateKeyPairSync("ed25519").privateKey,
): Hub {
  const client = new Database(file);
  client.pragma("journal_mode = WAL");
  const lacks = (table: string, column: string) => {
    const columns = client.pragma(`table_info(${table})`) as { name: string }[];
    return columns.length > 0 && !columns.some(({ name }) => name === column);
  };
  if (lacks("events", "hash") || lacks("jobs", "photo")) {
    client.close();
    throw new OldNetwork("This network was made by an older version");
  }
  client.exec(CREATE);
  return { db: drizzle(client), now, key };
}
