import { z } from "zod";
import {
  applyEdit,
  checkEdit,
  type Edit,
  editSchema,
  LEAST_SHARE,
  measureLight,
  type Photo,
} from "../core/studio/photo";
import { checkPoster, type Look, looksSchema, PARTS, type Words } from "../core/studio/poster";
import { designPrompt } from "./prompts/design";
import { photoPrompt } from "./prompts/photo";
import { accept, askUntilGood, submit, type Tools } from "./work";

const posterWork = z.object({
  words: z.object({ title: z.string(), when: z.string(), where: z.string(), call: z.string() }),
  mostLetters: z.number(),
  liked: z.array(z.array(z.string())),
});

/** The agent's own stand-in for the words it will never see: its words again, up to the most letters. */
function stretched(words: Words, most: number): Words {
  const longer = (text: string) => {
    let out = text;
    for (const word of `${text} ${text} ${text}`.split(" "))
      if (`${out} ${word}`.length <= most) out = `${out} ${word}`;
    return out;
  };
  return Object.fromEntries(PARTS.map((part) => [part, longer(words[part])])) as Words;
}

const whatIsWrong = (error: z.ZodError) =>
  error.issues.slice(0, 8).map((issue) => `${issue.path.join(".")}: ${issue.message}`);

export async function designPoster(tools: Tools, contractId: string): Promise<void> {
  const { deadline, work } = await accept(tools, contractId, posterWork);
  const longer = stretched(work.words, work.mostLetters);
  const poster = await askUntilGood<z.infer<typeof designPrompt.schema>, { looks: Look[] }>(tools, {
    contractId,
    deadline,
    prompt: designPrompt,
    data: work,
    giveUp: "CANNOT_MEET_CHECKS",
    judge: (draft) => {
      const read = looksSchema.safeParse(draft);
      if (!read.success)
        return { fix: { last: draft, badFormat: whatIsWrong(read.error) }, why: "Bad format" };
      const { looks } = read.data;
      const problems = [...checkPoster(looks, work.words), ...checkPoster(looks, longer)];
      const texts = [...new Set(problems.map((p) => JSON.stringify(p)))];
      if (texts.length === 0) return { good: read.data };
      const why = [...new Set(problems.map((p) => p.code))].join(", ");
      return { fix: { last: looks, wrong: texts.map((text) => JSON.parse(text)) }, why };
    },
  });
  if (poster) await submit(tools, contractId, poster);
}

const box = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() });
const photoWork = z.object({
  use: z.string(),
  ratio: z.tuple([z.number(), z.number()]),
  subject: z.string(),
  photo: z.object({ width: z.number(), height: z.number(), light: z.array(z.number()), subject: box }),
  light: z.object({ mean: z.number(), spread: z.number(), lost: z.number() }),
});

/** Pixels kept free around the subject, because it moves a little between two photos. */
const ROOM = 3;

/** Average light of each 10 by 10 square, so the AI can reason about a crop without the picture. */
function blocks(photo: Photo): number[][] {
  const at = (row: number, column: number) => {
    const crop = { x: column * 10, y: row * 10, w: 10, h: 10 };
    return measureLight(applyEdit(photo, { crop, brightness: 0, contrast: 1 })).mean;
  };
  const columns = Array.from({ length: photo.width / 10 }, (_, column) => column);
  return Array.from({ length: photo.height / 10 }, (_, row) => columns.map((column) => at(row, column)));
}

/** The crop sizes worth trying: the right shape, room for the subject, and the subject large enough. */
function cropSizes({ width, height, subject }: Photo, [across, down]: [number, number]) {
  const sizes = Array.from({ length: 80 }, (_, i) => ({ w: across * (i + 1), h: down * (i + 1) }));
  return sizes.filter(
    ({ w, h }) =>
      w <= width &&
      h <= height &&
      w >= subject.w + 2 * ROOM &&
      h >= subject.h + 2 * ROOM &&
      (subject.w * subject.h) / (w * h) >= LEAST_SHARE,
  );
}

export async function editPhoto(tools: Tools, contractId: string): Promise<void> {
  const { deadline, work } = await accept(tools, contractId, photoWork);
  const { photo, ratio, use, subject, light } = work;
  const { width, height, subject: subjectBox } = photo;
  const edit = await askUntilGood<z.infer<typeof photoPrompt.schema>, Edit>(tools, {
    contractId,
    deadline,
    prompt: photoPrompt,
    data: {
      use,
      shape: ratio,
      subject,
      subjectBox,
      width,
      height,
      sizes: cropSizes(photo, ratio),
      light,
      blocks: blocks(photo),
    },
    giveUp: "CANNOT_MEET_CHECKS",
    judge: ({ working: _, ...draft }) => {
      const { x, y, w, h } = draft.crop;
      const whole = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
      const read = editSchema.safeParse({ ...draft, crop: whole });
      if (!read.success)
        return { fix: { last: draft, badFormat: whatIsWrong(read.error) }, why: "Bad format" };
      const wrong = checkEdit(photo, ratio, read.data);
      const s = subjectBox;
      const spare = Math.min(
        s.x - whole.x,
        s.y - whole.y,
        whole.x + whole.w - s.x - s.w,
        whole.y + whole.h - s.y - s.h,
      );
      if (wrong.length === 0 && spare >= ROOM) return { good: read.data };
      const cropLight = measureLight(applyEdit(photo, { crop: whole, brightness: 0, contrast: 1 })).mean;
      const after = measureLight(applyEdit(photo, read.data)).mean;
      const note = spare < ROOM ? { roomAroundSubject: spare } : {};
      return {
        fix: {
          last: read.data,
          wrong,
          averageLightOfCropBefore: cropLight,
          changeBrightnessBy: 130 - after,
          ...note,
        },
        why: wrong.map((p) => p.code).join(", ") || "Too little room around the subject",
      };
    },
  });
  if (edit) await submit(tools, contractId, edit);
}
