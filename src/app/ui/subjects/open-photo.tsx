"use client";

import { type ChangeEvent, useState } from "react";

export function newCanvas(width: number, height: number) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  return { canvas, pen: canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D };
}

/** iPhone photos say what they are in their first bytes, whatever the file is called. */
async function isHeic(file: Blob): Promise<boolean> {
  const start = new TextDecoder("latin1").decode(await file.slice(4, 12).arrayBuffer());
  return /^ftyp(heic|heix|heim|heis|hevc|hevx|mif1|msf1)$/.test(start);
}

/** Most browsers cannot open iPhone photos. The converter is large, so it is fetched only when needed. */
async function decode(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch (error) {
    if (!(await isHeic(file))) throw error;
    const { heicTo } = await import("heic-to/csp");
    return createImageBitmap(await heicTo({ blob: file, type: "image/jpeg", quality: 0.95 }));
  }
}

/** Reads a photo on this device, made smaller if it is larger than needed. Nothing is sent anywhere. */
export async function openPhoto(file: Blob, longest: number): Promise<HTMLCanvasElement> {
  const picture = await decode(file);
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
  const size = (length: number) => Math.max(1, Math.round(length * scale));
  const { canvas, pen } = newCanvas(size(picture.width), size(picture.height));
  pen.fillStyle = "#fff"; // A see-through picture gets white behind it.
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return canvas;
}

type Props = {
  plain?: boolean;
  longest: number;
  open: (photo: HTMLCanvasElement) => void;
  fail: (why: string) => void;
};

/** The button for adding a photo. It looks and works like any other button, with a keyboard too. */
export function UploadPhoto({ plain = false, longest, open, fail }: Props) {
  const [opening, setOpening] = useState(false);
  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // So the same file can be chosen again.
    if (!file) return;
    setOpening(true);
    try {
      open(await openPhoto(file, longest));
    } catch {
      fail("This file could not be opened as a photo. Try a JPEG, PNG or HEIC.");
    }
    setOpening(false);
  };
  return (
    <label
      className={`button cursor-pointer focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-[#1F4FBF] ${plain ? "button-plain" : ""}`}
    >
      {opening ? "Opening the photo" : "Upload a photo"}
      <input
        type="file"
        accept="image/*,.heic,.heif"
        className="sr-only"
        disabled={opening}
        onChange={choose}
      />
    </label>
  );
}
