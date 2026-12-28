import { z } from "zod";
import { seededRandom } from "../classroom";

/** A small picture drawn by code. `light` holds red, green and blue for each pixel, row by row. */
export type Photo = { width: number; height: number; light: number[]; subject: Box };
export type Box = { x: number; y: number; w: number; h: number };

export const editSchema = z.strictObject({
  crop: z.strictObject({
    x: z.number().int().min(0).max(200),
    y: z.number().int().min(0).max(200),
    w: z.number().int().min(1).max(200),
    h: z.number().int().min(1).max(200),
  }),
  brightness: z.number().min(-150).max(150),
  contrast: z.number().min(0.5).max(3),
});
export type Edit = z.infer<typeof editSchema>;

const WIDTH = 120;
const HEIGHT = 80;
const USES = [
  { use: "a square club badge", ratio: [1, 1] },
  { use: "a wide web banner", ratio: [2, 1] },
  { use: "a tall phone story", ratio: [2, 3] },
] as const;
const SUBJECTS = [
  { name: "a red balloon", colour: [214, 60, 52] },
  { name: "a yellow balloon", colour: [236, 190, 50] },
  { name: "a white balloon", colour: [238, 238, 232] },
] as const;

/** Draws one shot. `shift` moves the subject and the light a little, as between two photos of one shoot. */
function draw(seed: number, shift: { x: number; y: number; light: number }): Photo {
  const random = seededRandom(seed);
  const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
  const { colour } = SUBJECTS[between(0, SUBJECTS.length - 1)];
  const [w, h] = [between(14, 20), between(16, 22)];
  const subject = {
    x: between(24, WIDTH - w - 24) + shift.x,
    y: between(18, HEIGHT - h - 18) + shift.y,
    w,
    h,
  };
  const dim = (random() < 0.7 ? 0.32 + random() * 0.18 : 1.3) + shift.light;
  const horizon = between(48, 60);
  const light: number[] = [];
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) {
      const dx = (x + 0.5 - subject.x - w / 2) / (w / 2);
      const dy = (y + 0.5 - subject.y - h / 2) / (h / 2);
      const sky = 200 - y * 1.1;
      const base: readonly number[] =
        dx * dx + dy * dy <= 1
          ? colour
          : y < horizon
            ? [sky * 0.62, sky * 0.82, sky]
            : [96, 140 - (y - horizon), 74];
      const grain = ((x * 7 + y * 13) % 9) - 4;
      for (const value of base) light.push(Math.round(Math.max(0, Math.min(255, value * dim + grain))));
    }
  return { width: WIDTH, height: HEIGHT, light, subject };
}

/** The photo and its use. The second shot is HUB ONLY. */
export function photoBrief(seed: number) {
  const random = seededRandom(seed + 50_000);
  const step = () => Math.round(random() * 4) - 2;
  const { use, ratio } = USES[Math.floor(random() * USES.length)];
  const subject = SUBJECTS[Math.floor(seededRandom(seed)() * SUBJECTS.length)].name;
  return {
    use,
    ratio: [...ratio] as [number, number],
    subject,
    photo: draw(seed, { x: 0, y: 0, light: 0 }),
    second: draw(seed, { x: step(), y: step(), light: (random() - 0.5) * 0.04 }),
  };
}

const clamp = (value: number) => Math.max(0, Math.min(255, value));

/** Does the edit for real. Contrast works around the middle grey, then brightness is added. */
export function applyEdit(
  { width, height, light, subject }: Photo,
  { crop, brightness, contrast }: Edit,
): Photo {
  const out: number[] = [];
  const [right, bottom] = [Math.min(width, crop.x + crop.w), Math.min(height, crop.y + crop.h)];
  for (let y = crop.y; y < bottom; y++)
    for (let x = crop.x; x < right; x++)
      for (let c = 0; c < 3; c++)
        out.push(clamp((light[(y * width + x) * 3 + c] - 128) * contrast + 128 + brightness));
  const moved = { ...subject, x: subject.x - crop.x, y: subject.y - crop.y };
  return {
    width: Math.max(0, right - crop.x),
    height: Math.max(0, bottom - crop.y),
    light: out,
    subject: moved,
  };
}

/** Average light, how spread out it is, and the share of pixels lost to pure black or white. */
export function measureLight({ light }: Photo) {
  const greys: number[] = [];
  for (let i = 0; i < light.length; i += 3)
    greys.push(0.299 * light[i] + 0.587 * light[i + 1] + 0.114 * light[i + 2]);
  const count = Math.max(1, greys.length);
  const mean = greys.reduce((sum, value) => sum + value, 0) / count;
  const spread = Math.sqrt(greys.reduce((sum, value) => sum + (value - mean) ** 2, 0) / count);
  const lost = greys.filter((value) => value < 2 || value > 253).length / count;
  return { mean: Math.round(mean), spread: Math.round(spread), lost: Math.round(lost * 100) / 100 };
}

export const LIGHT = { low: 105, high: 155, slack: 12, lost: 0.08 };
export const LEAST_SHARE = 0.1;
/** Pixels kept free around the subject, because it moves a little between two photos. */
export const ROOM = 3;

/** The crop sizes worth trying: the right shape, room for the subject, and the subject large enough. */
export function cropSizes({ width, height, subject }: Photo, [across, down]: [number, number]) {
  const sizes = Array.from({ length: 200 }, (_, i) => ({ w: across * (i + 1), h: down * (i + 1) }));
  return sizes.filter(
    ({ w, h }) =>
      w <= width &&
      h <= height &&
      w >= Math.min(width, subject.w + 2 * ROOM) &&
      h >= Math.min(height, subject.h + 2 * ROOM) &&
      (subject.w * subject.h) / (w * h) >= LEAST_SHARE,
  );
}

export type PhotoCode =
  | "CROP_OFF_PHOTO"
  | "WRONG_SHAPE"
  | "SUBJECT_CUT"
  | "SUBJECT_TOO_SMALL"
  | "TOO_DARK"
  | "TOO_BRIGHT"
  | "DETAIL_LOST"
  | "SECOND_PHOTO_CUT"
  | "SECOND_PHOTO_LIGHT";
export type PhotoProblem = { code: PhotoCode; more?: string };

const whole = ({ width, height, subject: s }: Photo) =>
  s.x >= 0 && s.y >= 0 && s.x + s.w <= width && s.y + s.h <= height;

/** Checks the edit on the photo in the brief. The agent runs this too. */
export function checkEdit(photo: Photo, ratio: [number, number], edit: Edit): PhotoProblem[] {
  const { crop } = edit;
  if (crop.x + crop.w > photo.width || crop.y + crop.h > photo.height) return [{ code: "CROP_OFF_PHOTO" }];
  const found: PhotoProblem[] = [];
  const shape = crop.w / crop.h / (ratio[0] / ratio[1]);
  if (Math.abs(shape - 1) > 0.04) found.push({ code: "WRONG_SHAPE", more: `${crop.w} by ${crop.h}` });
  const after = applyEdit(photo, edit);
  const { mean, lost } = measureLight(after);
  const share = (photo.subject.w * photo.subject.h) / (crop.w * crop.h);
  if (!whole(after)) found.push({ code: "SUBJECT_CUT" });
  if (share < LEAST_SHARE) found.push({ code: "SUBJECT_TOO_SMALL", more: `${Math.round(share * 100)}%` });
  if (mean < LIGHT.low) found.push({ code: "TOO_DARK", more: `average ${mean}` });
  if (mean > LIGHT.high) found.push({ code: "TOO_BRIGHT", more: `average ${mean}` });
  if (lost > LIGHT.lost)
    found.push({ code: "DETAIL_LOST", more: `${Math.round(lost * 100)}% of the picture` });
  return found;
}

/** HUB ONLY. The same edit on a photo the agent never saw. */
export function checkSecondPhoto(second: Photo, edit: Edit): PhotoProblem[] {
  const after = applyEdit(second, edit);
  const { mean } = measureLight(after);
  const found: PhotoProblem[] = [];
  if (!whole(after)) found.push({ code: "SECOND_PHOTO_CUT" });
  if (mean < LIGHT.low - LIGHT.slack || mean > LIGHT.high + LIGHT.slack)
    found.push({ code: "SECOND_PHOTO_LIGHT", more: `average ${mean}` });
  return found;
}
