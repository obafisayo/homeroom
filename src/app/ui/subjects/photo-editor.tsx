"use client";

import { type PointerEvent, useCallback, useEffect, useRef, useState } from "react";
import { type Adjust, adjust, cropFor, lightOf, UNCHANGED } from "@/core/studio/adjust";
import { LIGHT, photoBrief } from "@/core/studio/photo";
import { Checks, Slider, saveCanvas } from "./controls";
import { newCanvas, UploadPhoto } from "./open-photo";

/** Large phone photos are made smaller first, so the sliders stay quick. */
const LONGEST = 2400;
const PREVIEW = 720;
const SHAPES = [
  { name: "As it is", shape: null },
  { name: "Square", shape: 1 },
  { name: "Wide banner, 2 by 1", shape: 2 },
  { name: "Tall story, 2 by 3", shape: 2 / 3 },
];
const WHOLE = { shape: 0, zoom: 1, across: 0.5, down: 0.5 };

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

export function PhotoEditor() {
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [frame, setFrame] = useState(WHOLE);
  const [tone, setTone] = useState<Adjust>(UNCHANGED);
  const [light, setLight] = useState({ mean: 0, lost: 0 });
  const [problem, setProblem] = useState<string | null>(null);
  const screen = useRef<HTMLCanvasElement>(null);

  /** Draws the edit at any size. The preview is small and the download is full size. */
  const drawOn = useCallback(
    (canvas: HTMLCanvasElement, longest: number) => {
      if (!source) return;
      const crop = cropFor(source, { ...frame, shape: SHAPES[frame.shape].shape });
      const scale = Math.min(longest / Math.max(crop.w, crop.h), longest === PREVIEW ? 6 : 1);
      canvas.width = Math.max(1, Math.round(crop.w * scale));
      canvas.height = Math.max(1, Math.round(crop.h * scale));
      const pen = canvas.getContext("2d", { willReadFrequently: true });
      if (!pen) return;
      pen.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
      const image = pen.getImageData(0, 0, canvas.width, canvas.height);
      adjust(image.data, tone);
      pen.putImageData(image, 0, 0);
      return lightOf(image.data);
    },
    [source, frame, tone],
  );
  useEffect(() => {
    const now = screen.current && drawOn(screen.current, PREVIEW);
    if (now) setLight(now);
  }, [drawOn]);

  const start = (canvas: HTMLCanvasElement) => {
    setSource(canvas);
    setFrame(WHOLE);
    setTone(UNCHANGED);
    setProblem(null);
  };
  /** Dragging the picture moves it behind the crop, as on a phone. */
  const drag = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!source || !event.buttons) return;
    const crop = cropFor(source, { ...frame, shape: SHAPES[frame.shape].shape });
    const scale = crop.w / event.currentTarget.getBoundingClientRect().width;
    const shift = (share: number, moved: number, room: number) =>
      room <= 0 ? share : Math.max(0, Math.min(1, share - (moved * scale) / room));
    setFrame({
      ...frame,
      across: shift(frame.across, event.movementX, source.width - crop.w),
      down: shift(frame.down, event.movementY, source.height - crop.h),
    });
  };
  const download = async () => {
    const { canvas } = newCanvas(1, 1);
    drawOn(canvas, LONGEST);
    if (!(await saveCanvas(canvas, "photo.jpg", "image/jpeg"))) setProblem("The photo could not be saved.");
  };

  const percent = (share: number) => `${Math.round(share * 100)}%`;
  const problems = [
    light.mean < LIGHT.low &&
      `Too dark. The average light is ${light.mean}, and ${LIGHT.low} to ${LIGHT.high} is asked for.`,
    light.mean > LIGHT.high &&
      `Too bright. The average light is ${light.mean}, and ${LIGHT.low} to ${LIGHT.high} is asked for.`,
    light.lost > LIGHT.lost &&
      `${percent(light.lost)} of the picture is pure black or white, so detail is lost there.`,
  ].filter((each) => each !== false);
  return (
    <>
      <div className="mt-5 flex flex-wrap items-center gap-3">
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
      {source && (
        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
          <div>
            <canvas
              ref={screen}
              role="img"
              aria-label="Your edited photo"
              className="max-h-[70vh] max-w-full cursor-move touch-none border border-line"
              onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
              onPointerMove={drag}
            />
            <p className="mt-2 text-note">Zoom in or choose a shape, then drag the photo to frame it.</p>
          </div>
          <div>
            <label className="block">
              Shape
              <select
                className="mt-1 min-h-11 w-full rounded border border-[#7C8AA5] bg-white px-3"
                value={frame.shape}
                onChange={(event) => setFrame({ ...frame, shape: Number(event.target.value) })}
              >
                {SHAPES.map(({ name }, index) => (
                  <option key={name} value={index}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <div className="mt-3 grid gap-1">
              <Slider
                {...{
                  label: "Zoom",
                  min: 1,
                  max: 5,
                  step: 0.05,
                  value: frame.zoom,
                  shown: percent(frame.zoom),
                }}
                set={(zoom) => setFrame({ ...frame, zoom })}
              />
              <Slider
                {...{ label: "Left to right", min: 0, max: 1, step: 0.01, value: frame.across }}
                shown={percent(frame.across)}
                set={(across) => setFrame({ ...frame, across })}
              />
              <Slider
                {...{ label: "Top to bottom", min: 0, max: 1, step: 0.01, value: frame.down }}
                shown={percent(frame.down)}
                set={(down) => setFrame({ ...frame, down })}
              />
              <Slider
                {...{ label: "Brightness", min: -150, max: 150, value: tone.brightness }}
                set={(brightness) => setTone({ ...tone, brightness })}
              />
              <Slider
                {...{ label: "Contrast", min: 0.5, max: 3, step: 0.05, value: tone.contrast }}
                shown={percent(tone.contrast)}
                set={(contrast) => setTone({ ...tone, contrast })}
              />
              <Slider
                {...{
                  label: "Color",
                  min: 0,
                  max: 2,
                  step: 0.05,
                  value: tone.colour,
                  shown: percent(tone.colour),
                }}
                set={(colour) => setTone({ ...tone, colour })}
              />
            </div>
            <Checks problems={problems} good={`Well lit, with an average light of ${light.mean}.`} />
            <p className="mt-2 text-note">
              This measures light only. Code does not know what your photo shows, so check nothing important
              is cut off.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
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
            </div>
          </div>
        </div>
      )}
    </>
  );
}
