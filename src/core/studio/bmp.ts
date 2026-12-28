import type { Photo } from "./photo";

/** Writes a picture as a BMP file, the simplest format every browser can show. */
export function toBmp({ width, height, light }: Photo): Uint8Array<ArrayBuffer> {
  const row = Math.ceil((width * 3) / 4) * 4; // Each row must fill whole groups of 4 bytes.
  const bytes = new Uint8Array(54 + row * height);
  const view = new DataView(bytes.buffer);
  bytes.set([0x42, 0x4d]);
  view.setUint32(2, bytes.length, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, -height, true); // Below 0 means the top row comes first.
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 3;
      const to = 54 + y * row + x * 3;
      for (let c = 0; c < 3; c++) bytes[to + c] = Math.round(light[from + 2 - c]);
    }
  return bytes;
}
