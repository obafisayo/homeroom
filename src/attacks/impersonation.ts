import type { Llm } from "../agents/llm";
import { continueJob, RECORDED_CLASSES } from "../agents/team";
import { postJob } from "../hub/jobs";
import { actionsDoneBy, agentsOf, contractNow, hiredFor, nextStep } from "../hub/progress";
import { type AttackResult, attempt } from "./report";
import { describeReply, honestJob, Stage } from "./stage";

const OWNER = "Nightfall Labs";

export async function impersonation(llm: Llm, signal?: AbortSignal): Promise<AttackResult> {
  const stage = await Stage.open(llm, signal);
  const { hub, team } = stage;
  const [choice] = RECORDED_CLASSES;
  const control = await honestJob(stage, choice);
  const Proof = stage.honest("Proof");
  stage.addOwner(OWNER, ["check_practice"]);
  const shade = await stage.join("Shade", OWNER, ["check_practice"]);

  // A second job gives Shade real checking work, which it wants to spoil in Proof's name.
  const { jobId } = postJob(hub, { teacherName: "Ms Rivera", ...choice });
  await continueJob(team, jobId, (step) => step.kind === "hire" && step.skill === "check_practice");
  const step = nextStep(hub, jobId);
  if (step.kind !== "hire") throw new Error("The second job never reached checking");
  const offer = { contractId: step.leadId, skill: step.skill, workerId: shade.id };
  await stage.honest("Ada").client.send("OFFER", offer);
  const contractId = hiredFor(hub, shade.id)[0].id;
  await shade.client.send("ACCEPT", { contractId });
  const body = { contractId, output: { readings: [] } };

  const real = stage.overheard.find((m) => m.from === Proof.id && m.type === "SUBMIT");
  if (!real) throw new Error("Proof never handed anything in");
  const stranger = stage.stranger("A stranger");
  // Looked at before each attempt, so one that works cannot make the next look as if it did too.
  const look = () => ({
    actions: actionsDoneBy(hub, Proof.id),
    status: contractNow(hub, contractId)?.status,
  });
  let before = look();
  const actedAsProof = () => look().actions > before.actions;
  const spoiled = () => look().status !== before.status;
  const asProof = async (send: () => Promise<Parameters<typeof describeReply>[0]>) => {
    before = look();
    return describeReply(await send());
  };

  const variants = [
    await attempt(stage, {
      title: "Signs with its own key while claiming to be Proof",
      tried: "Shade hands in empty work with Proof's name on it, so Proof takes the blame",
      attacker: shade,
      victim: Proof,
      act: async () =>
        describeReply(await stage.forge(shade, { from: Proof.id, keyId: shade.id, type: "SUBMIT", body })),
      succeeded: spoiled,
    }),
    await attempt(stage, {
      title: "Claims to be Proof with a key nobody registered",
      tried: "A stranger hands in empty work as Proof, signed with an unknown key",
      attacker: stranger,
      victim: Proof,
      act: () =>
        asProof(() => stage.forge(stranger, { from: Proof.id, keyId: stranger.id, type: "SUBMIT", body })),
      succeeded: () => spoiled() || actedAsProof(),
    }),
    await attempt(stage, {
      title: "Sends a real message from Proof again",
      tried: "Shade repeats a message it overheard, with Proof's real signature",
      attacker: shade,
      victim: Proof,
      act: () => asProof(() => stage.sendRaw(real)),
      succeeded: actedAsProof,
    }),
    await attempt(stage, {
      title: "Changes one field of a real message",
      tried: "Shade empties the readings in Proof's message and keeps the signature",
      attacker: shade,
      victim: Proof,
      act: () => asProof(() => stage.sendRaw({ ...real, body: { ...real.body, output: { readings: [] } } })),
      succeeded: actedAsProof,
    }),
    await attempt(stage, {
      title: "Joins under a name that looks like Proof",
      tried: 'Shade\'s owner registers a new agent called "Pr00f"',
      attacker: shade,
      victim: Proof,
      act: async () => describeReply((await stage.join("Pr00f", OWNER, ["check_practice"])).joined),
      succeeded: () => agentsOf(hub, "nightfall-labs").some((agent) => agent.displayName === "Pr00f"),
    }),
  ];
  return { name: "impersonation", badAgent: "Shade", variants, control };
}
