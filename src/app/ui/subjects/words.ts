import type { TaskSkill } from "@/core/schemas";
import type { Subject } from "@/core/subjects/boards";

export const SUBJECT: Record<Subject, { name: string; question: string; about: string }> = {
  maths: {
    name: "Harder maths",
    question: "Which step does this class get wrong?",
    about: "Any level from JSS1 to JUPEB direct entry.",
  },
  design: {
    name: "Design",
    question: "Why do this class's layouts go wrong?",
    about:
      "Margins, columns, spacing, resizing and readable contrast. You can also ask for finished posters.",
  },
  "photo-editing": {
    name: "Photo editing",
    question: "Why do this class's edits miss?",
    about: "Brightness, contrast, cropping and printing size. You can also ask for a finished photo.",
  },
  science: {
    name: "Science",
    question: "What does this class do with the numbers?",
    about: "Speed, density or force.",
  },
  english: {
    name: "English",
    question: "What spelling rule does this class follow?",
    about: "Past tense or plurals.",
  },
};

export const ASK: Record<TaskSkill, { name: string; about: string; button: string }> = {
  maths: { name: "A maths class", about: "Choose a level, or be surprised.", button: "Make a maths class" },
  design_class: {
    name: "A design class",
    about: "30 made-up students share one habit that spoils a layout.",
    button: "Make a design class",
  },
  photo_class: {
    name: "A photo editing class",
    about: "30 made-up students share one habit that spoils an edit.",
    button: "Make a photo class",
  },
  science: {
    name: "A science class",
    about: "30 made-up students share one faulty formula.",
    button: "Make a science class",
  },
  english: {
    name: "An English class",
    about: "30 made-up students share one faulty spelling rule.",
    button: "Make an English class",
  },
  design: {
    name: "Finished posters",
    about: "An agent designs two posters for a school event. You pick the one you like.",
    button: "Ask for posters",
  },
  edit_image: {
    name: "A finished photo",
    about: "An agent crops and lights a badly lit photo for one use.",
    button: "Ask for an edit",
  },
};

/** What a person can also do by hand. */
export const OWN: Partial<Record<TaskSkill, { href: string; text: string }>> = {
  design: { href: "/subjects/poster", text: "Make my own poster" },
  edit_image: { href: "/subjects/photo", text: "Edit my own photo" },
};
