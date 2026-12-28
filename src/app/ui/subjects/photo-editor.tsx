"use client";

import { useEffect, useState } from "react";
import type { Adjust, Crop } from "@/core/studio/adjust";
import { averageLight, SQUARE, squaresFor } from "@/core/studio/own-photo";
import { photoBrief } from "@/core/studio/photo";
import { dropDraft, keepDraft, readDraft } from "./drafts";
import { newCanvas, openPhoto, UploadPhoto } from "./open-photo";
import type { Frame } from "./photo-controls";
import { PhotoDesk } from "./photo-desk";

/** Large phone photos are made smaller first, so the sliders stay quick. */
export const LONGEST = 2400;
export type Squares = { across: number; down: number; light: number[] };
export type Settings = { frame: Frame; tone: Adjust; keep: Crop | null };
type Opened = { id: number; canvas: HTMLCanvasElement; squares: Squares; settings: Settings | null };

/** A photo drawn by code, for anyone who has none to hand. */
function sample(): HTMLCanvasElement {
  const { photo } = photoBrief(1000 + Math.floor(Math.random() * 9000));
  const { canvas, pen } = newCanvas(photo.width, photo.height);
  const image = pen.createImageData(photo.width, photo.height);
  for (let i = 0; i < photo.width * photo.height; i++)
    image.data.set([photo.light[i * 3], photo.light[i * 3 + 1], photo.light[i * 3 + 2], 255], i * 4);
  pen.putImageData(image, 0, 0);
  return canvas;
}

function squaresOf(photo: HTMLCanvasElement): Squares {
  const { across, down } = squaresFor(photo);
  const { canvas, pen } = newCanvas(across * SQUARE, down * SQUARE);
  pen.imageSmoothingQuality = "high";
  pen.drawImage(photo, 0, 0, canvas.width, canvas.height);
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  return { across, down, light: averageLight(data, across, down) };
}

const asFile = (canvas: HTMLCanvasElement) =>
  new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.95));

/** Opens a photo, or the one this browser kept from last time. */
export function PhotoEditor() {
  const [opened, setOpened] = useState<Opened | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [kept, setKept] = useState(true);

  useEffect(() => {
    let here = true;
    const back = async () => {
      const photo = await readDraft<{ file: Blob; squares: Squares }>("photo");
      if (!photo) return;
      const settings = await readDraft<Settings>("photo-settings");
      const canvas = await openPhoto(photo.file, LONGEST);
      // Someone may have opened another photo while this one was being read.
      if (here) setOpened((now) => now ?? { id: 0, canvas, squares: photo.squares, settings });
    };
    back().catch(() => setProblem("The photo kept from last time could not be opened."));
    return () => {
      here = false;
    };
  }, []);

  const start = async (canvas: HTMLCanvasElement) => {
    const squares = squaresOf(canvas);
    setOpened({ id: Date.now(), canvas, squares, settings: null });
    setProblem(null);
    try {
      await dropDraft("photo-settings");
      await keepDraft("photo", { file: await asFile(canvas), squares });
      setKept(true);
    } catch {
      setKept(false);
    }
  };
  const remove = async () => {
    setOpened(null);
    await Promise.all([dropDraft("photo"), dropDraft("photo-settings")]).catch(() => null);
  };
  return (
    <>
      <div data-tour="open" className="mt-5 flex flex-wrap items-center gap-3">
        <UploadPhoto longest={LONGEST} open={start} fail={setProblem} />
        <button type="button" className="button button-plain" onClick={() => start(sample())}>
          Use a sample
        </button>
      </div>
      {problem && (
        <p role="alert" className="mt-3 text-fail">
          {problem}
        </p>
      )}
      {opened && <PhotoDesk key={opened.id} {...opened} kept={kept} remove={remove} fail={setProblem} />}
    </>
  );
}
