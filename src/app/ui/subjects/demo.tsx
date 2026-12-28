import type { Subject } from "@/core/subjects/boards";
import type { LessonView } from "./lesson";
import { Answer } from "./lesson-parts";
import { hasPicture, LessonPicture } from "./lesson-picture";
import { SciencePicture } from "./science-picture";

type Example = Pick<LessonView["practice"][number], "ask" | "at" | "right" | "faulty"> & { topic: string };

/** One wrong answer for each empty board. Real questions from its topics, with the numbers filled in. */
export const SAMPLE: Record<Subject, Example & { faulty: string }> = {
  maths: {
    ...{ topic: "Order of operations", ask: "Work out 4 + 3 \u00d7 5.", at: null },
    ...{ right: "19", faulty: "35" },
  },
  design: {
    topic: "Resizing a logo",
    ask: "A logo is 6 cm wide and 4 cm tall. It must become 12 cm wide without being stretched. How tall will it be, in cm?",
    ...{ at: { a: 6, b: 4, c: 12, d: 0 }, right: "8", faulty: "4" },
  },
  "photo-editing": {
    topic: "Cropping around the subject",
    ask: "A photo is 1200 pixels wide. The middle of a face is 850 pixels from the left. A crop 400 pixels wide must have the face in its center. How far from the left does the crop start?",
    ...{ at: { a: 1200, b: 400, c: 850, d: 0 }, right: "650", faulty: "400" },
  },
  science: {
    topic: "speed",
    ask: "A bike goes 24 miles in 3 hours. What is its speed, in miles per hour?",
    ...{ at: null, right: "8", faulty: "72" },
  },
  english: { topic: "past tense", ask: "Write the past tense: go", at: null, right: "went", faulty: "goed" },
};

/** Written out in full, because the build keeps only the class names it can read. */
const PRINTED: Record<Subject, string> = {
  maths: "print-maths",
  design: "print-design",
  "photo-editing": "print-photo-editing",
  science: "print-science",
  english: "print-english",
};

const One = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div>
    <p className="w-fit bg-paper px-1 font-bold">{title}</p>
    <div className="write-on font-hand text-example">{children}</div>
  </div>
);

/** One question, done the class's way and the right way, on the surface this subject is taught on. */
export function Demo({ subject, example }: { subject: Subject; example: Example }) {
  const { topic, ask, at, right, faulty } = example;
  if (!faulty) return null;
  const drawn = at !== null && hasPicture(topic);
  return (
    <figure>
      <figcaption className="max-w-[46em] pb-3">{ask}</figcaption>
      <div data-tour="work" className={`print ${PRINTED[subject]}`}>
        {subject === "science" && <SciencePicture topic={topic} ask={ask} />}
        {drawn ? (
          <LessonPicture topic={topic} at={at} right={right} faulty={faulty} />
        ) : (
          <div className="grid gap-x-12 gap-y-4 sm:grid-cols-2">
            <One title="The class's way">
              <Answer text={faulty} mistake />
            </One>
            <One title="The right way">
              <Answer text={right} />
            </One>
          </div>
        )}
      </div>
    </figure>
  );
}
