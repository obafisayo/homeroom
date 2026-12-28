"use client";

import { type PointerEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  type Adjust,
  adjust,
  type Crop,
  cropFor,
  frameFor,
  isCut,
  lightOf,
  UNCHANGED,
} from "@/core/studio/adjust";
import { ownPhoto } from "@/core/studio/own-photo";
import { LIGHT } from "@/core/studio/photo";
import { AskAgent, cropShares } from "./ask-agent";
import { Checks, saveCanvas } from "./controls";
import { KEPT, NOT_KEPT, useKept } from "./drafts";
import { newCanvas } from "./open-photo";
import { boxBetween, MarkControls, MOST_ZOOM, PhotoControls, percent, SHAPES, WHOLE } from "./photo-controls";
import { LONGEST, type Settings, type Squares } from "./photo-editor";

const PREVIEW = 720;
const MIDDLE: Crop = { x: 0.3, y: 0.3, w: 0.4, h: 0.4 };
const ratioOf = (index: number) => {
  const { shape } = SHAPES[index];
  return shape && shape[0] / shape[1];
};

type Props = {
  canvas: HTMLCanvasElement;
  squares: Squares;
  settings: Settings | null;
  kept: boolean;
  remove: () => void;
  fail: (why: string) => void;
};

/** One open photo and everything a person can do to it. */
export function PhotoDesk({ canvas: source, squares, settings, kept, remove, fail }: Props) {
  const [frame, setFrame] = useState(settings?.frame ?? WHOLE);
  const [tone, setTone] = useState<Adjust>(settings?.tone ?? UNCHANGED);
  const [keep, setKeep] = useState<Crop | null>(settings?.keep ?? null);
  const [marking, setMarking] = useState(false);
  const [light, setLight] = useState({ mean: 0, lost: 0 });
  const screen = useRef<HTMLCanvasElement>(null);
  const corner = useRef<{ x: number; y: number } | null>(null);
  const settingsKept = useKept("photo-settings", { frame, tone, keep });
  // While marking, the whole photo is shown, or the box could not go around something already cropped out.
  const shown = marking ? WHOLE : frame;
  const crop = cropFor(source, { ...shown, shape: ratioOf(shown.shape) });

  /** Draws the edit at any size. The preview is small and the download is full size. */
  const drawOn = useCallback(
    (canvas: HTMLCanvasElement, longest: number) => {
      const { x, y, w, h } = cropFor(source, { ...shown, shape: ratioOf(shown.shape) });
      const scale = Math.min(longest / Math.max(w, h), longest === PREVIEW ? 6 : 1);
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const pen = canvas.getContext("2d", { willReadFrequently: true });
      if (!pen) return;
      pen.drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
      const image = pen.getImageData(0, 0, canvas.width, canvas.height);
      adjust(image.data, tone);
      pen.putImageData(image, 0, 0);
      return lightOf(image.data);
    },
    [source, shown, tone],
  );
  useEffect(() => {
    const now = screen.current && drawOn(screen.current, PREVIEW);
    if (now) setLight(now);
  }, [drawOn]);

  const press = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    corner.current = marking ? pointOf(event) : null;
  };
  /** Draws the box while marking. Otherwise it moves the picture behind the crop, as on a phone. */
  const drag = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!event.buttons) return;
    if (marking) return corner.current ? setKeep(boxBetween(corner.current, pointOf(event))) : undefined;
    const scale = crop.w / event.currentTarget.getBoundingClientRect().width;
    const shift = (share: number, moved: number, room: number) =>
      room <= 0 ? share : Math.max(0, Math.min(1, share - (moved * scale) / room));
    setFrame({
      ...frame,
      across: shift(frame.across, event.movementX, source.width - crop.w),
      down: shift(frame.down, event.movementY, source.height - crop.h),
    });
  };
  const mark = () => {
    setKeep(keep ?? MIDDLE);
    setMarking(true);
  };
  const download = async () => {
    const { canvas } = newCanvas(1, 1);
    drawOn(canvas, LONGEST);
    if (!(await saveCanvas(canvas, "photo.jpg", "image/jpeg"))) fail("The photo could not be saved.");
  };

  const asked = `${LIGHT.low} to ${LIGHT.high} is asked for.`;
  const problems = [
    keep && isCut(source, crop, keep) && "Part of what you marked is cut off.",
    light.mean < LIGHT.low && `Too dark. The average light is ${light.mean}, and ${asked}`,
    light.mean > LIGHT.high && `Too bright. The average light is ${light.mean}, and ${asked}`,
    light.lost > LIGHT.lost &&
      `${percent(light.lost)} of the picture is pure black or white, so detail is lost there.`,
  ].filter((each) => typeof each === "string");
  const box = marking && keep;
  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
      <div>
        <div data-tour="picture" className="relative inline-block max-w-full align-top">
          <canvas
            ref={screen}
            role="img"
            aria-label={marking ? "Your whole photo, for marking" : "Your edited photo"}
            className={`block max-h-[70vh] max-w-full touch-none border border-line ${marking ? "cursor-crosshair" : "cursor-move"}`}
            onPointerDown={press}
            onPointerMove={drag}
          />
          {box && (
            <div
              className="pointer-events-none absolute border-[3px] border-white outline outline-2 outline-[#1F4FBF]"
              style={{
                left: percent(box.x),
                top: percent(box.y),
                width: percent(box.w),
                height: percent(box.h),
              }}
            />
          )}
        </div>
        <p className="mt-2 text-note">
          {marking
            ? "Drag from one corner to the other."
            : "Zoom in or choose a shape, then drag the photo to frame it."}
        </p>
      </div>
      {box ? (
        <div>
          <MarkControls keep={box} setKeep={setKeep} done={() => setMarking(false)} />
        </div>
      ) : (
        <div data-tour="controls">
          <PhotoControls {...{ frame, tone, setFrame, setTone }} />
          <Checks
            problems={problems}
            good={`Well lit, with an average light of ${light.mean}${keep ? ", and all you marked is in it" : ""}.`}
          />
          {keep ? (
            <button type="button" className="link py-2" onClick={mark}>
              Change what must stay in
            </button>
          ) : (
            <p className="mt-2 text-note">
              Code cannot see what your photo shows. Mark it, and code warns you if it is cut.
            </p>
          )}
          <AskAgent
            own={keep && ownPhoto(squares, keep, SHAPES[frame.shape].shape)}
            mark={mark}
            use={(edit, own) => {
              setFrame({
                ...frame,
                ...frameFor(source, ratioOf(frame.shape), cropShares(edit, own), keep ?? MIDDLE, MOST_ZOOM),
              });
              setTone({ brightness: edit.brightness, contrast: edit.contrast, colour: tone.colour });
            }}
          />
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4">
            <button type="button" className="button" onClick={download}>
              Download photo
            </button>
            <button
              type="button"
              className="link py-2"
              onClick={() => {
                setFrame(WHOLE);
                setTone(UNCHANGED);
              }}
            >
              Undo all changes
            </button>
            <button type="button" className="link py-2" onClick={remove}>
              Remove this photo
            </button>
          </div>
          <p className="mt-2 text-note">{kept && settingsKept ? KEPT : NOT_KEPT}</p>
        </div>
      )}
    </div>
  );
}

/** Where the pointer is, as shares of the photo. */
function pointOf(event: PointerEvent<HTMLCanvasElement>) {
  const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
  return { x: (event.clientX - left) / width, y: (event.clientY - top) / height };
}
