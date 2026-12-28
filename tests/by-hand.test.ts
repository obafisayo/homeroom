import { expect, test } from "vitest";
import { adjust, cropFor, lightOf, UNCHANGED } from "@/core/studio/adjust";
import { applyEdit, measureLight, photoBrief } from "@/core/studio/photo";
import { checkPoster, PAGE, wordsOnPhoto } from "@/core/studio/poster";
import { fitted, moveTo, START_LOOKS, START_WORDS } from "@/core/studio/starts";

test.each(START_LOOKS)("$name passes every check, so a person starts from something good", ({ look }) => {
  expect(checkPoster([fitted(look, START_WORDS)], START_WORDS)).toEqual([]);
});

test("a person's poster meets the same checks as an agent's", () => {
  const look = structuredClone(START_LOOKS[0].look);
  look.texts[1].colour = "#F4F4F4";
  expect(checkPoster([fitted(look, START_WORDS)], START_WORDS).map((p) => p.code)).toEqual(["LOW_CONTRAST"]);
  const words = { ...START_WORDS, title: "Supercalifragilistic" };
  expect(checkPoster([fitted(START_LOOKS[0].look, words)], words).map((p) => p.code)).toContain(
    "TEXT_DOES_NOT_FIT",
  );
});

test("a dragged piece stays on the page", () => {
  const box = { x: 10, y: 10, w: 100, h: 50 };
  expect(moveTo(box, -40, 9999)).toEqual({ ...box, x: 0, y: PAGE.height - 50 });
});

test("the photo editor changes and measures light as the network does", () => {
  const { photo } = photoBrief(1000);
  const crop = { x: 0, y: 0, w: photo.width, h: photo.height };
  const pixels = new Uint8ClampedArray(photo.width * photo.height * 4);
  for (let i = 0; i < pixels.length / 4; i++)
    pixels.set([...photo.light.slice(i * 3, i * 3 + 3), 255], i * 4);
  const before = pixels.slice();
  adjust(pixels, UNCHANGED);
  expect(pixels).toEqual(before);
  adjust(pixels, { brightness: 30, contrast: 1.4, colour: 1 });
  const network = measureLight(applyEdit(photo, { crop, brightness: 30, contrast: 1.4 }));
  expect(Math.abs(lightOf(pixels).mean - network.mean)).toBeLessThanOrEqual(1);
  adjust(pixels, { ...UNCHANGED, colour: 0 });
  expect(Math.abs(pixels[0] - pixels[2])).toBeLessThanOrEqual(1);
});

test("every crop has the shape asked for and stays inside the photo", () => {
  const photo = { width: 1200, height: 800 };
  for (const shape of [null, 1, 2, 2 / 3])
    for (const zoom of [1, 1.7, 5])
      for (const at of [0, 0.5, 1]) {
        const { x, y, w, h } = cropFor(photo, { shape, zoom, across: at, down: at });
        expect(Math.abs(w / h - (shape ?? 1.5))).toBeLessThan(0.02);
        expect(x >= 0 && y >= 0 && x + w <= photo.width && y + h <= photo.height).toBe(true);
      }
});

test("words on a photo are never called readable, unless a rectangle is behind them", () => {
  const look = fitted(START_LOOKS[0].look, START_WORDS);
  const everywhere = { x: 0, y: 0, w: PAGE.width, h: PAGE.height };
  // Only the title has a rectangle behind it in this layout.
  expect(wordsOnPhoto(look, everywhere).map((p) => p.part)).toEqual(["when", "where", "call"]);
  expect(wordsOnPhoto(look, { x: 0, y: 560, w: 600, h: 40 })).toEqual([]);
});
