import { z } from "zod";
import { readingsSchema } from "../core/schemas";
import { checkerPrompt } from "./prompts/checker";
import { accept, askUntilGood, submit, type Tools } from "./work";

const workShape = z.object({ stories: z.array(z.object({ storyId: z.string(), story: z.string() })) });

const BAD_NUMBERS = "Each fraction needs whole numbers that are not negative";

/** Reads each story without the Writer's sums. It cannot tell which story is the hub's test. */
export async function checkPracticeStories(tools: Tools, contractId: string): Promise<void> {
  const { deadline, work } = await accept(tools, contractId, workShape);
  tools.say(`Reads ${work.stories.length} stories without seeing any answers`);
  const readings = await askUntilGood(tools, {
    contractId,
    deadline,
    prompt: checkerPrompt,
    data: { stories: work.stories },
    giveUp: "CANNOT_MEET_CHECKS",
    judge: (output) => {
      const read = readingsSchema.safeParse(output);
      if (!read.success) return { fix: BAD_NUMBERS, why: BAD_NUMBERS };
      const missing = work.stories.filter((s) => !read.data.readings.some((r) => r.storyId === s.storyId));
      if (missing.length === 0) return { good: read.data };
      return {
        fix: { missing: missing.map((s) => s.storyId) },
        why: `${missing.length} stories were left out`,
      };
    },
  });
  if (readings) await submit(tools, contractId, readings);
}
