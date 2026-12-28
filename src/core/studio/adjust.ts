/** What a person can change in the photo editor. Brightness and contrast work as they do for the agent. */
export type Adjust = { brightness: number; contrast: number; colour: number };
export const UNCHANGED: Adjust = { brightness: 0, contrast: 1, colour: 1 };

/** Changes pixels in place. They are red, green, blue and see-through, as a canvas gives them. */
export function adjust(pixels: Uint8ClampedArray, { brightness, contrast, colour }: Adjust): void {
  for (let i = 0; i < pixels.length; i += 4) {
    const grey = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
    for (let c = 0; c < 3; c++) {
      const tinted = grey + (pixels[i + c] - grey) * colour;
      // This kind of array rounds, and cuts off below 0 and above 255.
      pixels[i + c] = (tinted - 128) * contrast + 128 + brightness;
    }
  }
}

/** Average light, and the share of pixels lost to pure black or white, as measured for the agent. */
export function lightOf(pixels: Uint8ClampedArray): { mean: number; lost: number } {
  let [sum, lost] = [0, 0];
  for (let i = 0; i < pixels.length; i += 4) {
    const grey = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
    sum += grey;
    if (grey < 2 || grey > 253) lost++;
  }
  const count = Math.max(1, pixels.length / 4);
  return { mean: Math.round(sum / count), lost: lost / count };
}

export type Crop = { x: number; y: number; w: number; h: number };

/** The largest crop of a shape, made smaller by `zoom` and placed by shares from 0 to 1. Null keeps the photo's shape. */
export function cropFor(
  photo: { width: number; height: number },
  { shape, zoom, across, down }: { shape: number | null; zoom: number; across: number; down: number },
): Crop {
  const ratio = shape ?? photo.width / photo.height;
  const full = Math.min(photo.width, photo.height * ratio);
  const w = Math.max(1, Math.round(full / zoom));
  const h = Math.max(1, Math.min(photo.height, Math.round(full / zoom / ratio)));
  return { x: Math.round((photo.width - w) * across), y: Math.round((photo.height - h) * down), w, h };
}
