"use client";

import type { ChangeEvent } from "react";

export function newCanvas(width: number, height: number) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  return { canvas, pen: canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D };
}

/** Reads a photo on this device, made smaller if it is larger than needed. Nothing is sent anywhere. */
async function openPhoto(file: File, longest: number): Promise<HTMLCanvasElement> {
  const picture = await createImageBitmap(file);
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
  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // So the same file can be chosen again.
    if (!file) return;
    try {
      open(await openPhoto(file, longest));
    } catch {
      fail("This file could not be opened as a photo. Try a JPEG or PNG.");
    }
  };
  return (
    <label
      className={`button cursor-pointer focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-[#1F4FBF] ${plain ? "button-plain" : ""}`}
    >
      Upload a photo
      <input type="file" accept="image/*" className="sr-only" onChange={choose} />
    </label>
  );
}
