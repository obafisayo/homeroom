import { z } from "zod";
import { MAX_SAY } from "../core/talk";
import type { OpenAsk } from "../hub/talk";
import { Refused } from "./client";
import { AiError } from "./llm";
import { talkPrompt } from "./prompts/talk";
import type { Tools } from "./work";

const TRIES = 2;

/** Answers the teacher in a signed message. The hub can refuse it, such as a hint that gives the answer. */
export async function answerTeacher(tools: Tools, ask: OpenAsk): Promise<void> {
  const { client, llm, name, signal } = tools;
  const { askId, contractId, question, work, output } = ask;
  let fix: string | null = null;
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    const reply = await llm.ask(talkPrompt, { agent: name, attempt, question, work, output, fix }, signal);
    const text = reply.ok ? reply.output.answer.trim() : "";
    if (text === "" || text.length > MAX_SAY) {
      fix = "The answer was empty or too long";
      continue;
    }
    try {
      await client.request("SAY", { contractId, askId, text }, z.object({ saved: z.literal(true) }));
      return;
    } catch (error) {
      if (!(error instanceof Refused) || error.reasonCode !== "GIVES_ANSWER") throw error;
      fix = "The hint gave the answer away";
    }
  }
  throw new AiError(`${name} could not give a good answer: ${fix?.toLowerCase()}.`);
}
