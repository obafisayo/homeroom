"use client";

import { type PointerEvent, useRef, useState } from "react";
import { checkPoster, type Look, PAGE, type Words, wordsOnPhoto } from "@/core/studio/poster";
import { fitted, moveTo, START_LOOKS, START_WORDS } from "@/core/studio/starts";
import { inWords } from "@/hub/reasons";
import { useTasks } from "../network";
import { Checks, ColourField } from "./controls";
import { UploadPhoto } from "./open-photo";
import { type Piece, PosterArt, type PosterPhoto } from "./poster-art";
import { type AnyBox, PART_NAMES, PosterFields } from "./poster-fields";
import { savePoster } from "./save-poster";

function Maker({ start, startWords }: { start: Look; startWords: Words }) {
  const [words, setWords] = useState(startWords);
  const [draft, setLook] = useState(start);
  const [chosen, setChosen] = useState<Piece>({ kind: "text", index: 0 });
  const [photo, setPhoto] = useState<PosterPhoto | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const art = useRef<SVGSVGElement>(null);
  const look = fitted(draft, words);
  const shape = chosen.kind === "shape" ? look.shapes[chosen.index] : undefined;

  /** A new photo goes in the middle, in its own shape. */
  const addPhoto = (canvas: HTMLCanvasElement) => {
    const scale = Math.min(PAGE.width / canvas.width, 400 / canvas.height);
    const [w, h] = [Math.round(canvas.width * scale), Math.round(canvas.height * scale)];
    const place = { x: Math.round((PAGE.width - w) / 2), y: Math.round((PAGE.height - h) / 2), w, h };
    setPhoto({ ...place, src: canvas.toDataURL("image/jpeg", 0.9) });
    setChosen({ kind: "photo", index: 0 });
    setFailed(null);
  };

  const change = (piece: Piece, changes: AnyBox) => {
    if (piece.kind === "photo") return setPhoto((now) => now && { ...now, ...changes });
    setLook((now) => {
      const key = piece.kind === "text" ? "texts" : "shapes";
      return {
        ...now,
        [key]: now[key].map((each, i) => (i === piece.index ? { ...each, ...changes } : each)),
      };
    });
  };
  const startFrom = (next: Look) => {
    setLook(next);
    setChosen({ kind: "text", index: 0 });
  };
  /** Follows the pointer until it is let go. */
  const grab = (piece: Piece, event: PointerEvent<SVGElement>) => {
    const svg = art.current;
    if (!svg) return;
    event.preventDefault();
    setChosen(piece);
    const box =
      piece.kind === "photo" ? photo : (piece.kind === "text" ? look.texts : look.shapes)[piece.index];
    if (!box) return;
    const scale = PAGE.width / svg.getBoundingClientRect().width;
    const from = { x: event.clientX, y: event.clientY };
    const move = (now: globalThis.PointerEvent) => {
      const to = moveTo(box, box.x + (now.clientX - from.x) * scale, box.y + (now.clientY - from.y) * scale);
      change(piece, { x: to.x, y: to.y });
    };
    const drop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", drop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
  };
  const addShape = (oval: boolean) => {
    setLook((now) => ({
      ...now,
      shapes: [...now.shapes, { x: 220, y: 300, w: 160, h: 160, fill: "#35669C", oval }],
    }));
    setChosen({ kind: "shape", index: look.shapes.length });
  };
  const removeShape = () => {
    setLook((now) => ({ ...now, shapes: now.shapes.filter((_, i) => i !== chosen.index) }));
    setChosen({ kind: "text", index: 0 });
  };
  const alignAll = (align: "left" | "center") =>
    setLook((now) => ({ ...now, texts: now.texts.map((each) => ({ ...each, align, x: 50, w: 500 })) }));

  const found = [...checkPoster([look], words), ...(photo ? wordsOnPhoto(look, photo) : [])];
  const problems = found.map(({ code, part, more }) => (
    <>
      {part && <strong>{PART_NAMES[part]}: </strong>}
      {inWords(code)}
      {more && ` (${more})`}.
    </>
  ));
  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,460px)_minmax(0,420px)]">
      <div>
        <PosterArt
          ref={art}
          look={look}
          words={words}
          label="Your poster"
          photo={photo}
          chosen={chosen}
          grab={grab}
        />
        <p className="mt-2 text-note">Drag any words, shape or photo to move it.</p>
      </div>
      <div>
        <fieldset>
          <legend className="font-bold">Start from</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {START_LOOKS.map(({ name, look: each }) => (
              <button
                key={name}
                type="button"
                className="button button-plain"
                onClick={() => startFrom(each)}
              >
                {name}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
          <UploadPhoto plain longest={1600} open={addPhoto} fail={setFailed} />
          <span className="text-note">It stays in this browser.</span>
        </div>
        <PosterFields
          {...{ look, words, photo, chosen, setChosen, setWords }}
          change={(changes) => change(chosen, changes)}
        />
        {shape && (
          <button type="button" className="link py-2" onClick={removeShape}>
            Remove this shape
          </button>
        )}
        {chosen.kind === "photo" && (
          <button
            type="button"
            className="link py-2"
            onClick={() => {
              setPhoto(null);
              setChosen({ kind: "text", index: 0 });
            }}
          >
            Remove the photo
          </button>
        )}
        <div className="mt-3 border-t border-line pt-2">
          <ColourField
            label="Page color"
            value={look.background}
            set={(background) => setLook((now) => ({ ...now, background }))}
          />
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
            <button type="button" className="link py-2" onClick={() => alignAll("left")}>
              Line up on the left
            </button>
            <button type="button" className="link py-2" onClick={() => alignAll("center")}>
              Center all words
            </button>
            {look.shapes.length < 5 && (
              <>
                <button type="button" className="link py-2" onClick={() => addShape(false)}>
                  Add a rectangle
                </button>
                <button type="button" className="link py-2" onClick={() => addShape(true)}>
                  Add an oval
                </button>
              </>
            )}
          </div>
        </div>
        <Checks problems={problems} good="Easy to read, nothing overlaps and the words line up." />
        <button
          type="button"
          className="button mt-4"
          onClick={async () => {
            const saved = art.current && (await savePoster(art.current).catch(() => false));
            setFailed(saved ? null : "The picture could not be saved. Try another browser.");
          }}
        >
          Download poster
        </button>
        {failed && (
          <p role="alert" className="mt-2 text-fail">
            {failed}
          </p>
        )}
      </div>
    </div>
  );
}

/** Starts from an agent's poster when the address names one, and from a ready layout otherwise. */
export function PosterMaker({ job, look }: { job: string | null; look: number }) {
  const { data, error } = useTasks();
  if (!job) return <Maker start={START_LOOKS[0].look} startWords={START_WORDS} />;
  if (!data) return <p className="mt-6">{error ? error.message : "Opening the poster."}</p>;
  const found = data.tasks.find((task) => task.id === job)?.result;
  const start = found?.kind === "design" ? found.looks[look] : undefined;
  if (found?.kind === "design" && start) return <Maker key={job} start={start} startWords={found.words} />;
  return (
    <>
      <p className="mt-6">That poster is no longer here, so this is a new one.</p>
      <Maker start={START_LOOKS[0].look} startWords={START_WORDS} />
    </>
  );
}
