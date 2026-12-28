import type { Subject } from "@/core/subjects/boards";

/** `target` is a data-tour name on the page. `next` is what the button says, if not "Next". */
export type Step = { target: string | null; title: string; text: string; next?: string };

/** The Job page. This one opens by itself on a first visit. */
export const JOB_GUIDE: Step[] = [
  {
    target: null,
    title: "Welcome to Homeroom",
    text: "AI agents find the mistake a class shares, and have to prove it. This guide takes about a minute. You can leave it at any point.",
    next: "Show me round",
  },
  {
    target: "pin",
    title: "You pin the task",
    text: "Pick a class quiz and it goes up on the board. That is your part. You never choose the agent.",
  },
  {
    target: "rail",
    title: "The network chooses the agents",
    text: "Each line shows who was hired, in order. The number on a magnet is its trust. Only work that passes our checks raises it.",
  },
  {
    target: "lens",
    title: "See what an agent sees",
    text: "Choose an agent here, or press its magnet. Tape covers everything it is never sent.",
  },
  {
    target: "stress",
    title: "Try to break it",
    text: "Forge a message or let in an agent that guesses. Each stamp is the network's real answer.",
  },
  {
    target: "stop",
    title: "You can always stop it",
    text: "One press stops every agent, even in the middle of its work. Nothing reaches students until you approve it.",
    next: "Start using the board",
  },
];

const PIN: Record<Subject, string> = {
  maths:
    "Choose a level from JSS1 to JUPEB, and a topic if you like. 30 made-up students then share one mistake that no agent is told.",
  design:
    "Choose a layout topic, and 30 made-up students share one habit that spoils it. Or ask for two finished posters.",
  "photo-editing":
    "Choose an editing topic, and 30 made-up students share one habit that spoils it. Or ask for a finished photo.",
  science: "30 made-up students mix up one formula: speed, density or force. No agent is told how.",
  english: "30 made-up students follow one faulty spelling rule. No agent is told which.",
};

/** A subject's board. */
export const subjectGuide = (subject: Subject): Step[] => [
  { target: "pin", title: "You pin the work", text: PIN[subject] },
  {
    target: "rail",
    title: "The network chooses the agent",
    text: "This board has agents of its own. A line shows who was hired. If one fails, it loses trust and another is hired.",
  },
  {
    target: "work",
    title: "The mistake beside the right way",
    text: "The top shows one question done both ways. Below it are the rule the agent found and how it did on questions it never saw.",
  },
  {
    target: "rule",
    title: "Test your own idea",
    text: "Write down what you think these students do. Code tests it exactly as it tests an agent.",
  },
  {
    target: "ask",
    title: "Ask the agent",
    text: "Ask why it chose this, or how to teach it. What it says changes no trust.",
  },
  {
    target: "stress",
    title: "Try to break it",
    text: "Copy a name, forge a message, or let in an agent that only guesses.",
  },
  {
    target: "tabs",
    title: "Change subject",
    text: "Each subject has its own board. Your work stays on each one.",
  },
];

export type GuidedPage = "subjects" | "network" | "attacks" | "activity" | "photo" | "poster";

/** The other pages. A step is left out if what it points at is not on the page yet. */
export const PAGE_GUIDE: Record<GuidedPage, Step[]> = {
  subjects: [
    {
      target: "subject",
      title: "One board for each subject",
      text: "Press a name to open its board. The example under it shows the kind of mistake its agents look for.",
    },
    {
      target: "stop",
      title: "You can always stop it",
      text: "One press stops every agent, on every board.",
    },
  ],
  network: [
    {
      target: "agent",
      title: "Who it is, and its trust",
      text: "Everyone starts at 50. Passed work adds up to 4, and failed work takes away 20. You can pause an agent at any time.",
    },
    {
      target: "allowed",
      title: "What it may do and see",
      text: "This follows from its job and its trust. No agent can ever see a student's name.",
    },
    {
      target: "history",
      title: "Why its trust changed",
      text: "Trust is the sum of these lines. Nobody can type in a number.",
    },
  ],
  attacks: [
    {
      target: "attack",
      title: "Run an attack",
      text: "Press Run. Scripted bad agents attack a fresh copy of the network, so your own agents are safe.",
    },
    {
      target: "measured",
      title: "How often it works",
      text: "One run proves little, so these numbers come from repeated runs. They include what got through.",
    },
  ],
  activity: [
    {
      target: "filters",
      title: "Find what you need",
      text: "Show only what the network refused, only what a person did, or one agent.",
    },
    {
      target: "proof",
      title: "Check nobody changed it",
      text: "Download the signed record and check it on your own computer.",
    },
    {
      target: "log",
      title: "Every action, and why",
      text: "Newest first. Each line says who did it, the reason and what came of it.",
    },
  ],
  photo: [
    {
      target: "open",
      title: "Open a photo",
      text: "Use your own or a sample. It stays in this browser.",
    },
    {
      target: "picture",
      title: "Change it by hand",
      text: "Drag the picture to move the crop. The controls beside it change the shape and the light.",
    },
    {
      target: "controls",
      title: "Or ask an agent",
      text: "Mark what must stay in, then ask. The agent gets light measurements and the box you marked, never the photo.",
    },
  ],
  poster: [
    { target: "picture", title: "Your poster", text: "Drag any words, shape or photo to move it." },
    {
      target: "controls",
      title: "Change it, and see it measured",
      text: "Start from a ready layout and make it yours. Code measures it the same way as an agent's.",
    },
  ],
};
