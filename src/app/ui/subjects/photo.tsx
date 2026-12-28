"use client";

import Link from "next/link";
import type { Task } from "../network";

type Result = Extract<Task["result"], { kind: "edit_image" }>;

function Picture({
  jobId,
  which,
  label,
  note,
}: {
  jobId: string;
  which: string;
  label: string;
  note: string;
}) {
  return (
    <figure>
      {/* biome-ignore lint/performance/noImgElement: a small picture made by the server on request */}
      <img
        src={`/api/tasks/photo?job=${jobId}&which=${which}`}
        alt={label}
        className="h-[220px] w-auto max-w-full border border-line object-contain"
      />
      <figcaption className="mt-1">
        <strong>{label}</strong>
        <br />
        {note}
      </figcaption>
    </figure>
  );
}

/** The photo before and after, and the second photo that tested the edit. */
export function PhotoResult({ jobId, result }: { jobId: string; result: Result }) {
  const { subject, ratio, edit, light, own } = result;
  if (own)
    return (
      <>
        <p className="mt-2 max-w-[46em]">
          The agent never got your photo. It got this: the average light in {own.across} by {own.down}{" "}
          squares, and the box you marked. There was no hidden test, and no trust changes, because you chose
          the photo.
        </p>
        <div className="mt-4">
          <Picture
            jobId={jobId}
            which="before"
            label="All the agent had"
            note={`Average light ${light.before}`}
          />
        </div>
        <Link className="link mt-3 inline-block py-1" href="/subjects/photo">
          Open the photo editor
        </Link>
      </>
    );
  return (
    <>
      <p className="mt-2 max-w-[46em]">
        The photo shows {subject}, drawn by code. It must become {ratio[0]} by {ratio[1]}, with the whole
        subject in it and an average light from 105 to 155.
      </p>
      <div className="mt-4 flex flex-wrap items-start gap-x-8 gap-y-6">
        <Picture jobId={jobId} which="before" label="Before" note={`Average light ${light.before}`} />
        {edit && (
          <>
            <Picture jobId={jobId} which="after" label="After" note={`Average light ${light.after}`} />
            <Picture
              jobId={jobId}
              which="second"
              label="Hidden test: a second photo"
              note={`Same edit, average light ${light.second}`}
            />
          </>
        )}
      </div>
      {edit && (
        <p className="mt-3">
          The edit: crop to {edit.crop.w} by {edit.crop.h} pixels, brightness {edit.brightness}, contrast{" "}
          {edit.contrast}.
        </p>
      )}
    </>
  );
}
