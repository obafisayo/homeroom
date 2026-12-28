"use client";

import { useState } from "react";
import { type OwnPhoto, SQUARE } from "@/core/studio/own-photo";
import type { Edit } from "@/core/studio/photo";
import { act, useTasks } from "../network";

type Props = {
  /** Null until the person has marked what must stay in. */
  own: OwnPhoto | null;
  use: (edit: Edit, own: OwnPhoto) => void;
  mark: () => void;
};

/** Asks a photo agent to plan the edit. It gets a few squares of light, and the browser does the work. */
export function AskAgent({ own, use, mark }: Props) {
  const { data } = useTasks();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const same = JSON.stringify(own);
  // Found by what was asked, so it is still here after a refresh.
  const task = data?.tasks.find(
    ({ result }) => own && result.kind === "edit_image" && JSON.stringify(result.own) === same,
  );
  const edit = task?.result.kind === "edit_image" ? task.result.edit : null;
  const name = task?.tries.at(-1)?.name ?? "A photo agent";
  const waiting = task ? task.status === "open" && !task.problem : false;
  const ask = async () => {
    setAsking(true);
    setProblem(await act("/api/tasks", { skill: "edit_image", photo: own }));
    setAsking(false);
  };
  return (
    <section className="mt-5 border-t border-line pt-3">
      <h2 className="font-bold">Ask an agent to edit it</h2>
      {data && !data.live ? (
        <p className="mt-1">This copy has no AI key, so agents cannot work here.</p>
      ) : !own ? (
        <>
          <p className="mt-1">First mark the part that must stay in the picture, such as a face.</p>
          <button type="button" className="button button-plain mt-2" onClick={mark}>
            Mark what must stay in
          </button>
        </>
      ) : (
        <>
          <p className="mt-1 text-note">
            It gets the light in {own.across} by {own.down} squares and your box, not the photo.
          </p>
          {edit ? (
            <button type="button" className="button mt-2" onClick={() => use(edit, own)}>
              Use {name}'s edit
            </button>
          ) : (
            <button type="button" className="button mt-2" disabled={asking || waiting || !data} onClick={ask}>
              {waiting ? `${name} is working` : "Ask an agent"}
            </button>
          )}
        </>
      )}
      <div aria-live="polite">
        {edit && task && <p className="mt-2">{name} planned an edit, and code checked it on the squares.</p>}
        {(problem ?? task?.problem) && <p className="mt-2 text-fail">{problem ?? task?.problem}</p>}
        {task && !edit && !waiting && !task.problem && (
          <p className="mt-2">No agent finished this one. Ask again, or mark a different part.</p>
        )}
      </div>
    </section>
  );
}

/** An agent's crop as shares of the photo. */
export const cropShares = ({ crop }: Edit, { across, down }: OwnPhoto) => ({
  x: crop.x / (across * SQUARE),
  y: crop.y / (down * SQUARE),
  w: crop.w / (across * SQUARE),
  h: crop.h / (down * SQUARE),
});
