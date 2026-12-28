import { z } from "zod";
import { gcd } from "../fraction";
import { type Box, cropSizes, type Photo } from "./photo";

/** Squares along the longer side. So few that nobody could be recognised from them. */
export const MOST_SQUARES = 12;
/** Each square stands for 10 by 10 pixels, so a person's photo is worked on like any other. */
export const SQUARE = 10;

const count = z.number().int().min(1).max(MOST_SQUARES);
const place = z
  .number()
  .int()
  .min(0)
  .max(MOST_SQUARES * SQUARE);

/** All that ever leaves the browser: average light in a few squares, a box, and the shape wanted. */
export const ownPhotoSchema = z
  .strictObject({
    across: count,
    down: count,
    light: z.array(z.number().int().min(0).max(255)).max(MOST_SQUARES ** 2),
    keep: z.strictObject({ x: place, y: place, w: place.min(1), h: place.min(1) }),
    ratio: z.tuple([count, count]),
  })
  .refine(({ across, down, light }) => light.length === across * down)
  .refine(({ across, down, keep: k }) => k.x + k.w <= across * SQUARE && k.y + k.h <= down * SQUARE);
export type OwnPhoto = z.infer<typeof ownPhotoSchema>;

export function toPhoto({ across, down, light, keep }: OwnPhoto): Photo {
  const [width, height] = [across * SQUARE, down * SQUARE];
  const pixels: number[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const value = light[Math.floor(y / SQUARE) * across + Math.floor(x / SQUARE)];
      pixels.push(value, value, value);
    }
  return { width, height, light: pixels, subject: keep };
}

/** The marked part must fit the shape, and fill at least a tenth of it. */
export const canBeCropped = (own: OwnPhoto) => cropSizes(toPhoto(own), own.ratio).length > 0;

/** How many squares a photo is cut into, keeping close to its shape. */
export function squaresFor({ width, height }: { width: number; height: number }) {
  const longest = Math.max(width, height);
  const share = (length: number) => Math.max(1, Math.round((length / longest) * MOST_SQUARES));
  return { across: share(width), down: share(height) };
}

/** Average light of each square, from pixels that are red, green, blue and see-through. */
export function averageLight(pixels: Uint8ClampedArray, across: number, down: number): number[] {
  const sums = new Array<number>(across * down).fill(0);
  for (let i = 0; i < pixels.length / 4; i++) {
    const square =
      Math.floor(i / (across * SQUARE) / SQUARE) * across + Math.floor((i % (across * SQUARE)) / SQUARE);
    sums[square] += 0.299 * pixels[i * 4] + 0.587 * pixels[i * 4 + 1] + 0.114 * pixels[i * 4 + 2];
  }
  return sums.map((sum) => Math.round(sum / SQUARE ** 2));
}

/** `keep` arrives as shares of the photo from 0 to 1, and is rounded outwards so nothing marked is lost. */
export function ownPhoto(
  squares: { across: number; down: number; light: number[] },
  keep: Box,
  shape: [number, number] | null,
): OwnPhoto {
  const { across, down } = squares;
  const [width, height] = [across * SQUARE, down * SQUARE];
  const x = Math.min(width - 1, Math.floor(keep.x * width));
  const y = Math.min(height - 1, Math.floor(keep.y * height));
  const w = Math.max(1, Math.min(width, Math.ceil((keep.x + keep.w) * width)) - x);
  const h = Math.max(1, Math.min(height, Math.ceil((keep.y + keep.h) * height)) - y);
  const same = gcd(across, down);
  return { ...squares, keep: { x, y, w, h }, ratio: shape ?? [across / same, down / same] };
}
