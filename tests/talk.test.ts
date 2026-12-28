import { beforeEach, describe, expect, test } from "vitest";
import { hiddenQuestions, makeClassroom } from "@/core/classroom";
import { rightAnswer } from "@/core/questions";
import { givesAnswer, readyAsks } from "@/core/talk";
import { pause, stopAll } from "@/hub/control";
import { GUESTS, welcomeOwner } from "@/hub/seed";
import { askAgent, closeAsk, talkAbout } from "@/hub/talk";
import { tryRule } from "@/hub/try-rule";
import { MINUTE, Network, readAll } from "./helpers";

let net: Network;
let jobId: string;
let contractId: string;
const [why] = readyAsks("diagnose", 0);
const own = (text: string) => ({ topic: "own" as const, item: null, text });

beforeEach(() => {
  net = new Network();
  ({ jobId, contractId } = net.diagnosed());
});

describe("talking to an agent", () => {
  test("an answer is saved once, and changes no trust, contract or verdict", () => {
    const { Ada, Quill } = net.bots;
    const before = [Ada.trust, net.contract(contractId), net.jobStatus(jobId), net.counts().trust];
    const { askId } = askAgent(net.hub, contractId, why);
    const say = { contractId, askId, text: "The tops and the bottoms were both added." };
    expect(Quill.send("SAY", say)).toMatchObject({ reasonCode: "NO_CONTRACT" });
    expect(Ada.send("SAY", say).ok).toBe(true);
    expect(Ada.send("SAY", say)).toMatchObject({ reasonCode: "NOT_ASKED" });
    expect([Ada.trust, net.contract(contractId), net.jobStatus(jobId), net.counts().trust]).toEqual(before);
    expect(talkAbout(net.hub, jobId)).toMatchObject([{ agent: "Ada", answer: say.text, waiting: false }]);
  });

  test("an agent cannot speak first, or after the question was closed", () => {
    const { Ada } = net.bots;
    const text = "Hello";
    expect(Ada.send("SAY", { contractId, askId: "made-up", text })).toMatchObject({
      reasonCode: "NOT_ASKED",
    });
    const { askId } = askAgent(net.hub, contractId, why);
    closeAsk(net.hub, askId);
    expect(Ada.send("SAY", { contractId, askId, text })).toMatchObject({ reasonCode: "NOT_ASKED" });
  });

  test("a student's name or a hidden question never reaches an agent, even if the teacher types it", () => {
    const { questions, students } = makeClassroom(1, "addBoth");
    const ask = (text: string) => () => askAgent(net.hub, contractId, own(text));
    const [first] = students[0].realName.split(" ");
    expect(ask(`Why did ${first.toLowerCase()} get this wrong?`)).toThrow("Leave out student names");
    const [{ a, b, c, d }] = hiddenQuestions(questions);
    expect(ask(`What about ${c}/${d} + ${a} / ${b}?`)).toThrow("kept from the agents");
    const open = askAgent(net.hub, contractId, own("What about 1/2 + 1/50?"));
    const given = JSON.stringify(open);
    for (const { realName } of students) expect(given).not.toContain(realName);
    expect(given).not.toMatch(/ruleName|hidden|matched/);
  });

  test("the hub refuses a hint that gives the answer, in any form", () => {
    const { contractId: written, questions } = net.written(contractId, net.bots.Quill);
    const [hint] = readyAsks("write_practice", 6);
    const { askId } = askAgent(net.hub, written, hint);
    const { n, d } = rightAnswer(questions[0]);
    const say = (text: string) => net.bots.Quill.send("SAY", { contractId: written, askId, text });
    expect(say(`It comes to ${n * 2}/${d * 2}.`)).toMatchObject({ reasonCode: "GIVES_ANSWER" });
    expect(say("Make both bottoms the same first.").ok).toBe(true);
    expect(givesAnswer("Think of 3 out of 4", { n: 3, d: 4 })).toBe(false);
  });

  test("a paused agent and a stopped network answer nothing", () => {
    const { askId } = askAgent(net.hub, contractId, why);
    pause(net.hub, net.bots.Ada.id, "Updating");
    const say = { contractId, askId, text: "Hello" };
    expect(net.bots.Ada.send("SAY", say)).toMatchObject({ reasonCode: "AGENT_PAUSED" });
    expect(() => askAgent(net.hub, contractId, why)).toThrow("cannot answer");
    stopAll(net.hub, "Stop");
    expect(() => askAgent(net.hub, contractId, why)).toThrow("stopped");
  });
});

describe("newcomers", () => {
  const [fern] = GUESTS;
  const invite = () => {
    welcomeOwner(net.hub, fern);
    return net.join(fern.displayName, fern.ownerName, [fern.skill]);
  };
  const ranking = (lead = net.diagnosed()) =>
    net.bots.Ada.ok("DISCOVER", { contractId: lead.contractId, skill: "write_practice" }).ranked.map(
      (agent: { displayName: string }) => agent.displayName,
    );
  /** Quill and Proof finish the open job, so work of each kind has passed. */
  const finish = () => {
    net.written(contractId, net.bots.Quill);
    const { contractId: check, work } = net.hire(contractId, "check_practice", net.bots.Proof);
    net.bots.Proof.ok("SUBMIT", { contractId: check, output: readAll(work.stories) });
    expect(net.jobStatus(jobId)).toBe("ready");
    net.time += MINUTE;
  };

  test("an agent that joins later gets one trial job, then trust decides", () => {
    finish();
    const { trust, id } = invite();
    expect(trust).toBe(50);
    const lead = net.diagnosed();
    expect(ranking(lead)).toEqual(["Fern", "Quill", "Inkwell"]);
    net.hire(lead.contractId, "write_practice", net.bots.Fern);
    expect(net.bots.Fern.id).toBe(id);
    expect(ranking()).toEqual(["Quill", "Inkwell", "Fern"]);
  });

  test("no trial for an agent that was there from the start, and none past the hiring rules", () => {
    const early = invite();
    finish();
    expect(ranking()).toEqual(["Quill", "Inkwell", "Fern"]);
    pause(net.hub, early.id, "Not today");
    expect(ranking()).toEqual(["Quill", "Inkwell"]);
  });
});

test("the teacher's own rule gets the same verdict as an agent's", () => {
  expect(tryRule(1, "addBoth", { top: "a + c", bottom: "b + d" }).verdict).toBe("PASSED");
  expect(tryRule(1, "addBoth", { top: "a * c", bottom: "b" }).verdict).toBe("FAILED");
});
