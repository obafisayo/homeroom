import { expect, test } from "vitest";
import { cropFor, frameFor, isCut } from "@/core/studio/adjust";
import {
  averageLight,
  canBeCropped,
  ownPhoto,
  ownPhotoSchema,
  squaresFor,
  toPhoto,
} from "@/core/studio/own-photo";
import { checkEdit, cropSizes, measureLight } from "@/core/studio/photo";

const light = (n: number) => Array.from({ length: n }, (_, i) => 40 + (i % 7) * 5);
const face = { x: 0.4, y: 0.25, w: 0.2, h: 0.3 };

test("only a few squares of light can be sent, never a picture", () => {
  for (const [width, height] of [
    [4032, 3024],
    [1080, 1920],
    [3000, 200],
    [50, 50],
  ]) {
    const { across, down } = squaresFor({ width, height });
    expect(Math.max(across, down)).toBe(12);
    const own = ownPhoto({ across, down, light: light(across * down) }, face, null);
    expect(ownPhotoSchema.safeParse(own).success).toBe(true);
  }
  const own = ownPhoto({ across: 12, down: 9, light: light(108) }, face, null);
  expect(ownPhotoSchema.safeParse({ ...own, across: 48, light: light(432) }).success).toBe(false);
  expect(ownPhotoSchema.safeParse({ ...own, light: light(107) }).success).toBe(false);
  expect(ownPhotoSchema.safeParse({ ...own, name: "class-photo.jpg" }).success).toBe(false);
  expect(ownPhotoSchema.safeParse({ ...own, keep: { x: 100, y: 0, w: 40, h: 10 } }).success).toBe(false);
});

test("each square is the average light of its own part", () => {
  const pixels = new Uint8ClampedArray(20 * 10 * 4);
  for (let i = 0; i < 200; i++) pixels.set(i % 20 < 10 ? [0, 0, 0, 255] : [200, 200, 200, 255], i * 4);
  expect(averageLight(pixels, 2, 1)).toEqual([0, 200]);
});

test("a marked part that cannot suit the shape is refused before anyone is hired", () => {
  const squares = { across: 12, down: 8, light: light(96) };
  expect(canBeCropped(ownPhoto(squares, face, [1, 1]))).toBe(true);
  expect(canBeCropped(ownPhoto(squares, { x: 0, y: 0.4, w: 1, h: 0.2 }, [1, 1]))).toBe(false);
  expect(canBeCropped(ownPhoto(squares, { x: 0.5, y: 0.5, w: 0.01, h: 0.01 }, null))).toBe(false);
});

test("a crop that passes on the squares keeps the marked part whole in the real photo", () => {
  let tried = 0;
  for (const [width, height] of [
    [4032, 3024],
    [1080, 1920],
    [1600, 900],
    [1000, 700],
  ])
    for (const shape of [null, [1, 1], [2, 1], [2, 3]] as ([number, number] | null)[])
      for (const keep of [face, { x: 0, y: 0, w: 0.25, h: 0.3 }, { x: 0.7, y: 0.6, w: 0.3, h: 0.4 }]) {
        const { across, down } = squaresFor({ width, height });
        const own = ownPhoto({ across, down, light: light(across * down) }, keep, shape);
        const photo = toPhoto(own);
        for (const { w, h } of cropSizes(photo, own.ratio)) {
          const at = (from: number, size: number, crop: number, length: number) =>
            Math.max(0, Math.min(length - crop, Math.round(from + size / 2 - crop / 2)));
          const { x: kx, y: ky, w: kw, h: kh } = own.keep;
          const crop = { x: at(kx, kw, w, photo.width), y: at(ky, kh, h, photo.height), w, h };
          const codes = checkEdit(photo, own.ratio, { crop, brightness: 60, contrast: 1 }).map((p) => p.code);
          expect(codes).not.toContain("SUBJECT_CUT");
          const shares = {
            x: crop.x / photo.width,
            y: crop.y / photo.height,
            w: w / photo.width,
            h: h / photo.height,
          };
          const ratio = shape && shape[0] / shape[1];
          const frame = frameFor({ width, height }, ratio, shares, keep, 10);
          expect(isCut({ width, height }, cropFor({ width, height }, { shape: ratio, ...frame }), keep)).toBe(
            false,
          );
          tried++;
        }
      }
  expect(tried).toBeGreaterThan(100);
});

test("a cut is noticed on every side", () => {
  const photo = { width: 1000, height: 1000 };
  const crop = { x: 300, y: 300, w: 400, h: 400 };
  expect(isCut(photo, crop, { x: 0.35, y: 0.35, w: 0.3, h: 0.3 })).toBe(false);
  for (const [x, y] of [
    [0.2, 0.35],
    [0.35, 0.2],
    [0.5, 0.35],
    [0.35, 0.5],
  ])
    expect(isCut(photo, crop, { x, y, w: 0.3, h: 0.3 })).toBe(true);
  expect(measureLight(toPhoto(ownPhoto({ across: 1, down: 1, light: [90] }, face, null))).mean).toBe(90);
});
