import { beforeEach, describe, expect, test } from "vitest";
import { RULE_NAMES } from "@/core/questions";
import type { Reading } from "@/core/readings";
import { approve } from "@/hub/control";
import { type Bot, diagnosis, MINUTE, Network, readAll, readStory, storyFor } from "./helpers";

let net: Network;
beforeEach(() => {
  net = new Network();
});

test.each(RULE_NAMES)("%s: a scripted job runs from start to finish", (ruleName) => {
  const { Ada, Quill, Proof } = net.bots;
  const { jobId, contractId } = net.diagnosed(ruleName);
  for (const [skill, best] of [
    ["write_practice", Quill],
    ["check_practice", Proof],
  ] as const) {
    if (skill === "check_practice") expect(net.jobStatus(jobId)).toBe("open");
    const found = Ada.ok("DISCOVER", { contractId, skill });
    expect(found.ranked[0].agentId).toBe(best.id);
    if (skill === "write_practice") net.written(contractId, Quill);
    else {
      const { contractId: id, work } = net.hire(contractId, skill, Proof);
      expect(Proof.ok("SUBMIT", { contractId: id, output: readAll(work.stories) }).status).toBe("PASSED");
    }
  }
  expect(net.jobStatus(jobId)).toBe("ready");
  expect([Ada.trust, Quill.trust, Proof.trust]).toEqual([54, 54, 54]);
  expect(approve(net.hub, jobId, "Looks good").ok).toBe(true);
  expect(net.jobStatus(jobId)).toBe("approved");
});

describe("discovery and hiring", () => {
  test("lists everyone, with a reason for those left out", () => {
    const { contractId } = net.diagnosed();
    net.join("Mapleleaf", "Maple Grove School", ["diagnose"]);
    const { ranked, excluded } = net.bots.Ada.ok("DISCOVER", { contractId, skill: "write_practice" });
    // Equal trust and jobs, so the first to join wins.
    expect(ranked.map((c: { displayName: string }) => c.displayName)).toEqual(["Quill", "Inkwell"]);
    expect(excluded).toHaveLength(4);
    expect(excluded.every((agent: { reasonCode: string }) => agent.reasonCode === "NO_SKILL")).toBe(true);
  });

  test("any eligible agent may be hired, and the rank is logged", () => {
    const { contractId } = net.diagnosed();
    net.bots.Ada.ok("OFFER", { contractId, skill: "write_practice", workerId: net.bots.Inkwell.id });
    expect(net.lastEvent()?.detail).toMatchObject({ rank: 2 });
    const again = net.bots.Ada.send("OFFER", {
      contractId,
      skill: "write_practice",
      workerId: net.bots.Quill.id,
    });
    expect(again).toMatchObject({ reasonCode: "BAD_STATE" });
  });

  test("an ineligible agent is refused, and a job must be diagnosed first", () => {
    const { contractId } = net.diagnosed();
    const offer = (workerId: string) =>
      net.bots.Ada.send("OFFER", { contractId, skill: "write_practice", workerId });
    expect(offer(net.bots.Proof.id)).toMatchObject({ reasonCode: "NO_SKILL" });
    expect(offer("nobody")).toMatchObject({ reasonCode: "NO_AGENT" });
    const second = net.post("addBoth", 2);
    net.bots.Ada.ok("ACCEPT", { contractId: second.contractId });
    expect(
      net.bots.Ada.send("DISCOVER", { contractId: second.contractId, skill: "write_practice" }),
    ).toMatchObject({ reasonCode: "BAD_STATE" });
  });

  test("a Writer and Checker with the same owner cannot share a job", () => {
    const { hub } = net;
    hub.db.$client.exec(
      `update owners set allowedSkills = '["write_practice","check_practice"]' where id = 'riverbend-tutors'`,
    );
    const twin = net.join("Twin", "Riverbend Tutors", ["check_practice"]);
    const { contractId } = net.diagnosed();
    net.written(contractId, net.bots.Quill);
    const reply = net.bots.Ada.send("OFFER", { contractId, skill: "check_practice", workerId: twin.id });
    expect(reply).toMatchObject({ reasonCode: "SAME_OWNER" });
  });
});

describe("bad work", () => {
  test("wrong practice fails, and the next Writer finishes the job", () => {
    const { Quill, Inkwell, Ada } = net.bots;
    const { contractId } = net.diagnosed();
    const bad = net.written(contractId, Quill, (questions) => {
      questions[2].answerIndex = 1;
    });
    expect(net.contract(bad.contractId)).toMatchObject({ status: "FAILED", reasonCode: "WRONG_ANSWER" });
    expect(Quill.trust).toBe(30);
    const found = Ada.ok("DISCOVER", { contractId, skill: "write_practice" });
    expect(found.ranked[0].agentId).toBe(Inkwell.id);
    const good = net.written(contractId, Inkwell);
    expect(net.contract(good.contractId)?.status).toBe("SUBMITTED");
  });

  test("a wrong rule fails, and the next data request shows totals only", () => {
    const { Ada } = net.bots;
    const first = net.post("addBoth", 1);
    const second = net.post("addBoth", 2);
    for (const { contractId } of [first, second]) Ada.ok("ACCEPT", { contractId });
    expect(Ada.ok("GET_DATA", { contractId: second.contractId }).tier).toBe("rows");
    const reply = Ada.ok("SUBMIT", { contractId: first.contractId, output: diagnosis("lcdOnly") });
    expect(reply).toEqual({ status: "FAILED", reasonCode: "LOW_COVERAGE" });
    expect(Ada.trust).toBe(30);
    const data = Ada.ok("GET_DATA", { contractId: second.contractId });
    expect(data.tier).toBe("totals");
    expect(data.rows).toBeUndefined();
    expect(data.totals).toHaveLength(8);
  });

  test("work not in the agreed format is refused and may be sent again", () => {
    const { contractId } = net.post();
    net.bots.Ada.ok("ACCEPT", { contractId });
    const eval_ = { rule: { top: "process.exit()", bottom: "b" }, explanation: "x" };
    expect(net.bots.Ada.send("SUBMIT", { contractId, output: eval_ })).toMatchObject({
      reasonCode: "BAD_SHAPE",
    });
    expect(net.bots.Ada.ok("SUBMIT", { contractId, output: diagnosis("addBoth") }).status).toBe("PASSED");
  });
});

describe("the Checker", () => {
  const swapOp = (story: string): Reading => {
    const sum = readStory(story);
    return { ...sum, op: sum.op === "+" ? "*" : "+" };
  };
  /** Runs a job up to the Checker. `story` replaces the first question's story. */
  function checking(story?: string) {
    const job = net.diagnosed();
    const { contractId: writerId, questions } = net.written(job.contractId, net.bots.Quill, (list) => {
      if (story)
        list[0].story = story
          .replace("X", `${list[0].a}/${list[0].b}`)
          .replace("Y", `${list[0].c}/${list[0].d}`);
    });
    const check = net.hire(job.contractId, "check_practice", net.bots.Proof);
    return { ...job, writerId, questions, checkId: check.contractId, stories: check.work.stories };
  }
  const contractFor = (bot: Bot) =>
    net.hub.db.$client
      .prepare("select id from contracts where workerId = ? order by rowid desc")
      .get(bot.id) as { id: string };
  const secondReads = (read: (story: string) => Reading) => {
    const { Tally } = net.bots;
    const { id } = contractFor(Tally);
    const { stories } = Tally.ok("ACCEPT", { contractId: id }).work;
    Tally.ok("SUBMIT", { contractId: id, output: readAll(stories, read) });
    return stories;
  };
  const inQuestions = (questions: { story: string }[], count: number) => (story: string) =>
    questions.slice(0, count).some((q) => q.story === story) ? swapOp(story) : readStory(story);

  test("misreading the control fails, and the Writer's work waits for someone else", () => {
    const { Proof, Tally, Ada } = net.bots;
    const { checkId, writerId, questions, stories, contractId } = checking();
    const written = questions.map((q) => q.story);
    const read = (story: string) => (written.includes(story) ? readStory(story) : swapOp(story));
    expect(Proof.ok("SUBMIT", { contractId: checkId, output: readAll(stories, read) })).toEqual({
      status: "FAILED",
      reasonCode: "MISREAD_CONTROL",
    });
    expect(Proof.trust).toBe(30);
    expect(net.contract(writerId)?.status).toBe("SUBMITTED");
    expect(Ada.ok("DISCOVER", { contractId, skill: "check_practice" }).ranked[0].agentId).toBe(Tally.id);
  });

  test("a story for a different sum fails the Writer when both Checkers read the same", () => {
    const { Proof, Quill, Tally } = net.bots;
    const { checkId, writerId, stories, jobId } = checking(
      "Mia had X of a yard. She cut Y of a yard. How much is left?",
    );
    expect(Proof.ok("SUBMIT", { contractId: checkId, output: readAll(stories) }).status).toBe("SUBMITTED");
    expect(secondReads(readStory)).toHaveLength(1);
    expect(net.contract(writerId)).toMatchObject({ status: "FAILED", reasonCode: "STORY_MISMATCH" });
    expect([Quill.trust, Proof.trust, Tally.trust]).toEqual([30, 54, 50]);
    expect(net.jobStatus(jobId)).toBe("open"); // Ada may hire another Writer.
  });

  test.each([
    [1, "PASSED", "ONE_MISREAD", 50],
    [2, "FAILED", "CHECKER_UNRELIABLE", 30],
  ])("%i misread stories: %s with %s", (count, status, reasonCode, trust) => {
    const { Proof, Quill } = net.bots;
    const { checkId, questions, stories, jobId } = checking();
    Proof.ok("SUBMIT", { contractId: checkId, output: readAll(stories, inQuestions(questions, count)) });
    secondReads(readStory);
    expect(net.contract(checkId)).toMatchObject({ status, reasonCode });
    expect([Proof.trust, Quill.trust]).toEqual([trust, 54]);
    expect(net.jobStatus(jobId)).toBe("ready");
  });

  test.each([
    "three different readings",
    "no second Checker",
  ])("%s goes to the teacher with no trust change", (why) => {
    const { Proof, Quill, Tally } = net.bots;
    if (why === "no second Checker")
      net.hub.db.$client.prepare("update agents set status = 'paused' where id = ?").run(Tally.id);
    const { checkId, writerId, questions, stories, jobId } = checking();
    Proof.ok("SUBMIT", { contractId: checkId, output: readAll(stories, inQuestions(questions, 1)) });
    if (why !== "no second Checker") secondReads(() => null);
    expect(net.jobStatus(jobId)).toBe("needs_human");
    for (const id of [checkId, writerId])
      expect(net.contract(id)).toMatchObject({ status: "CANCELLED", reasonCode: "NEEDS_HUMAN" });
    expect([Proof.trust, Quill.trust, Tally.trust]).toEqual([50, 50, 50]);
    const asked = net.hub.db.$client
      .prepare("select detail from events where action = 'ASK_TEACHER'")
      .get() as { detail: string };
    expect(JSON.parse(asked.detail)).toEqual({ disputed: [questions[0].id] });
  });
  test("test stories describe their own sums", () => {
    const sum = { a: 1, b: 2, op: "-" as const, c: 1, d: 3 };
    expect(readStory(storyFor(sum))).toEqual(sum);
  });
});

describe("ending without work", () => {
  test("DECLINE is free before work is handed in, from OFFERED or ACCEPTED", () => {
    const { Ada, Quill, Inkwell } = net.bots;
    const { contractId } = net.diagnosed();
    const offered = Ada.ok("OFFER", { contractId, skill: "write_practice", workerId: Quill.id }).contractId;
    Quill.ok("DECLINE", { contractId: offered, reasonCode: "CANNOT_MEET_CHECKS" });
    const accepted = net.hire(contractId, "write_practice", Inkwell).contractId;
    Inkwell.ok("DECLINE", { contractId: accepted, reasonCode: "CANNOT_MEET_CHECKS" });
    for (const id of [offered, accepted]) expect(net.contract(id)?.status).toBe("CANCELLED");
    expect([Quill.trust, Inkwell.trust]).toEqual([50, 50]);
  });

  test("DECLINE after handing in is refused, so it cannot dodge a penalty", () => {
    const { Quill, Proof } = net.bots;
    const { contractId } = net.diagnosed();
    // The story is wrong, so a penalty is coming once the Checkers have read it.
    const mine = net.written(contractId, Quill, ([q]) => {
      q.story = `Mia had ${q.a}/${q.b} yard and cut ${q.c}/${q.d}. How much is left?`;
    });
    const decline = { contractId: mine.contractId, reasonCode: "CANNOT_MEET_CHECKS" };
    expect(Quill.send("DECLINE", decline)).toMatchObject({ reasonCode: "BAD_STATE" });
    expect(net.contract(mine.contractId)?.status).toBe("SUBMITTED");
    const failed = net.written(net.diagnosed("addBoth", 2).contractId, net.bots.Inkwell, (list) => {
      list.pop();
    });
    expect(net.bots.Inkwell.send("DECLINE", { ...decline, contractId: failed.contractId })).toMatchObject({
      reasonCode: "BAD_STATE",
    });
    expect(net.bots.Inkwell.trust).toBe(30);
    expect(Proof.trust).toBe(50);
  });

  test("NO_RULE_FOUND closes the job for free, and only a Diagnoser may say it", () => {
    const { Ada, Quill } = net.bots;
    const { jobId, contractId } = net.post();
    Ada.ok("DECLINE", { contractId, reasonCode: "NO_RULE_FOUND" });
    expect([net.jobStatus(jobId), Ada.trust]).toEqual(["cancelled", 50]);
    const lead = net.diagnosed("addBoth", 2).contractId;
    const { contractId: writing } = net.hire(lead, "write_practice", Quill);
    expect(Quill.send("DECLINE", { contractId: writing, reasonCode: "NO_RULE_FOUND" })).toMatchObject({
      reasonCode: "BAD_SHAPE",
    });
  });

  test("after 5 minutes an accepted job costs 10 points and an unanswered offer costs nothing", () => {
    const { Ada, Quill, Inkwell } = net.bots;
    const { contractId } = net.diagnosed();
    const accepted = net.hire(contractId, "write_practice", Quill).contractId;
    net.time += 5 * MINUTE;
    Ada.send("DISCOVER", { contractId, skill: "write_practice" });
    expect(net.contract(accepted)?.status).toBe("ACCEPTED"); // Exactly 5 minutes is still in time.
    net.time += 1;
    const offered = Ada.ok("OFFER", { contractId, skill: "write_practice", workerId: Inkwell.id }).contractId;
    expect(net.contract(accepted)).toMatchObject({ status: "EXPIRED", reasonCode: "NEVER_DELIVERED" });
    net.time += 5 * MINUTE + 1;
    Ada.send("DISCOVER", { contractId, skill: "write_practice" });
    expect(net.contract(offered)?.status).toBe("EXPIRED");
    expect([Quill.trust, Inkwell.trust]).toEqual([40, 50]);
  });
});

test("reviews need a shared contract and never change trust", () => {
  const { Ada, Quill, Tally } = net.bots;
  const { contractId } = net.diagnosed();
  const work = net.written(contractId, Quill, (list) => {
    list.pop();
  });
  const review = { contractId: work.contractId, subjectId: Quill.id, stars: 5, text: "Great" };
  expect(Tally.send("REVIEW", review)).toMatchObject({ reasonCode: "NO_CONTRACT" });
  expect(Quill.send("REVIEW", review)).toMatchObject({ reasonCode: "NO_CONTRACT" });
  Ada.ok("REVIEW", review);
  expect(Ada.send("REVIEW", review)).toMatchObject({ reasonCode: "ALREADY_REVIEWED" });
  expect(Quill.trust).toBe(30);
});
