import { join } from "node:path";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, test } from "vitest";
import { hiddenQuestions, makeClassroom } from "@/core/classroom";
import { OldNetwork, openHub, trustEvents } from "@/hub/db";
import { postJob } from "@/hub/jobs";
import { lensOf } from "@/hub/lens";
import { boardView } from "@/hub/view-board";
import { tempFolder } from "./fake-ai";
import { diagnosis, MINUTE, Network, readAll } from "./helpers";

let net: Network;
beforeEach(() => {
  net = new Network();
  const job = net.diagnosed();
  net.written(job.contractId, net.bots.Quill);
  const { contractId, work } = net.hire(job.contractId, "check_practice", net.bots.Proof);
  net.bots.Proof.ok("SUBMIT", { contractId, output: readAll(work.stories) });
  net.time += MINUTE;
});
const firstName = () => {
  net.time += MINUTE;
  net.post();
  return boardView(net.hub).cards.at(-1)?.hires[0].name;
};

describe("a newcomer's trial", () => {
  test("burning one agent and joining a fresh one from the same owner does not jump the queue again", () => {
    const burner = net.newcomer("Burner", "diagnose");
    const { contractId } = net.post();
    expect(boardView(net.hub).cards.at(-1)?.hires[0].name).toBe("Burner");
    burner.ok("ACCEPT", { contractId });
    burner.ok("SUBMIT", {
      contractId,
      output: { rule: { top: "2 * a", bottom: "b + 1" }, explanation: "A guess." },
    });
    expect(burner.trust).toBe(30);
    net.time += MINUTE;
    const fresh = net.join("Clean Slate", "Burner Owner", ["diagnose"]);
    expect(fresh.trust).toBe(50);
    expect(firstName()).toBe("Ada");
  });

  test("a new owner still gets one trial. We limit this, we do not prevent it", () => {
    net.newcomer("One", "diagnose");
    expect(firstName()).toBe("One");
    net.newcomer("Two", "diagnose");
    expect(firstName()).toBe("Two");
    expect(firstName()).toBe("Ada");
  });

  test("on trial it sees 10 students, and the whole class once some work has passed", () => {
    const newcomer = net.newcomer("Fresh", "diagnose");
    const see = (contractId: string) => newcomer.ok("GET_DATA", { contractId }).rows.length;
    const { jobId, contractId } = net.post();
    newcomer.ok("ACCEPT", { contractId });
    expect(see(contractId)).toBe(10);
    expect(lensOf(net.hub, jobId, newcomer.id)).toMatchObject({ data: { rows: { length: 10 } } });
    newcomer.ok("SUBMIT", { contractId, output: diagnosis("addBoth") });
    expect(newcomer.trust).toBe(54);
    // Trust now decides. Pausing Ada is the simplest way to give the newcomer the next job.
    net.hub.db
      .insert(trustEvents)
      .values({ agentId: net.bots.Ada.id, points: -9, reasonCode: "LOW_COVERAGE", createdAt: net.time })
      .run();
    const next = net.post();
    newcomer.ok("ACCEPT", { contractId: next.contractId });
    expect(see(next.contractId)).toBe(30);
  });
});

describe("a class the teacher edited", () => {
  const { questions, students } = makeClassroom(1, "addBoth");
  const hidden = hiddenQuestions(questions);
  const edits = students.flatMap((_, student) =>
    hidden.map((q) => ({ student, question: q.id, answer: { n: q.a * q.c, d: q.b * q.d } })),
  );
  const post = (some = edits) =>
    postJob(net.hub, { teacherName: "Ms Rivera", classSeed: 1, ruleName: "addBoth", edits: some });

  test("fails a rule that no longer holds, and nobody's trust changes", () => {
    const { Ada } = net.bots;
    const { trust } = Ada;
    const { jobId, contractId } = post();
    Ada.ok("ACCEPT", { contractId });
    const sent = Ada.ok("GET_DATA", { contractId });
    expect(sent.questions.map((q: { id: string }) => q.id)).not.toContain("q9");
    Ada.ok("SUBMIT", { contractId, output: diagnosis("addBoth") });
    expect(net.jobStatus(jobId)).toBe("failed");
    expect(Ada.trust).toBe(trust);
    expect(boardView(net.hub).cards.at(-1)).toMatchObject({
      ...{ edited: edits.length, status: "failed" },
      hires: [{ trust: { capped: "you edited this class" } }],
    });
  });

  test("cannot change questions 1 to 8, or a student who is not there", () => {
    const answer = { n: 1, d: 2 };
    expect(() => post([{ student: 0, question: "q1", answer }])).toThrow("questions 9 to 12");
    expect(() => post([{ student: 30, question: "q9", answer }])).toThrow("questions 9 to 12");
  });
});

test.each([
  ["version 1", ""],
  ["the short-lived build with a requested column", ", requested text"],
])("a network saved by %s is refused, so the visitor starts a new one", (_, extra) => {
  const file = join(tempFolder(), "old.sqlite");
  const old = new Database(file);
  old.exec(`create table jobs (id text primary key, teacherName text not null, classSeed integer not null,
    ruleName text not null, status text not null, createdAt integer not null${extra});
    create table events (seq integer primary key, hash text not null)`);
  old.close();
  expect(() => openHub(file)).toThrow(OldNetwork);
});
