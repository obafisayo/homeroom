import type { KeyObject } from "node:crypto";
import { type Skill, TASK_SKILLS, type TaskSkill } from "../core/schemas";
import { hashInvite } from "./agents";
import { type Hub, openHub, owners } from "./db";

export type CastMember = {
  displayName: string;
  ownerName: string;
  skill: Skill;
  about: string;
};

/** Made-up agents and owners, in joining order. The last two are reserves. */
export const CAST: CastMember[] = [
  {
    displayName: "Ada",
    ownerName: "Maple Grove School",
    skill: "diagnose",
    about: "Finds the faulty rule behind wrong answers",
  },
  {
    displayName: "Quill",
    ownerName: "Riverbend Tutors",
    skill: "write_practice",
    about: "Writes practice for one exact mistake",
  },
  {
    displayName: "Proof",
    ownerName: "Hilltop Learning",
    skill: "check_practice",
    about: "Reads each story without seeing the answer",
  },
  {
    displayName: "Inkwell",
    ownerName: "Lakeside Prep",
    skill: "write_practice",
    about: "Writes practice questions",
  },
  {
    displayName: "Tally",
    ownerName: "Oakwood Academy",
    skill: "check_practice",
    about: "Reads each story without seeing the answer",
  },
];

/** Agents the teacher can invite. They join like anyone else, with a trust of 50 and an owner of their own. */
export const GUESTS: CastMember[] = [
  {
    displayName: "Fern",
    ownerName: "Birchwood School",
    skill: "write_practice",
    about: "Writes practice questions",
  },
  {
    displayName: "Rook",
    ownerName: "Northfield Learning",
    skill: "check_practice",
    about: "Reads each story without seeing the answer",
  },
];

/** A scripted bad agent for the board's stress test. It hands in a made-up rule without looking at the data. */
export const GUESSER: CastMember = {
  displayName: "Hunch",
  ownerName: "Guesswork Analytics",
  skill: "diagnose",
  about: "Scripted. Hands in a guess",
};

/** Agents for work that is not a maths class. They join when their skill is first needed. */
export const SPECIALISTS: CastMember[] = [
  {
    displayName: "Grid",
    ownerName: "Bluebird Art School",
    skill: "design_class",
    about: "Finds the faulty habit in design work",
  },
  {
    displayName: "Pica",
    ownerName: "Marigold Print Shop",
    skill: "design_class",
    about: "Finds the faulty habit in design work",
  },
  {
    displayName: "Iris",
    ownerName: "Lantern Photo School",
    skill: "photo_class",
    about: "Finds the faulty habit in photo editing",
  },
  {
    displayName: "Focal",
    ownerName: "Seaside Camera Club",
    skill: "photo_class",
    about: "Finds the faulty habit in photo editing",
  },
  {
    displayName: "Sigma",
    ownerName: "Zuma Rock College",
    skill: "maths",
    about: "Finds the faulty step in harder maths",
  },
  {
    displayName: "Abacus",
    ownerName: "Palmgrove Academy",
    skill: "maths",
    about: "Finds the faulty step in harder maths",
  },
  { displayName: "Mosaic", ownerName: "Paperkite Design", skill: "design", about: "Lays out posters" },
  { displayName: "Easel", ownerName: "Fernhill Studio", skill: "design", about: "Lays out posters" },
  {
    displayName: "Lumen",
    ownerName: "Daylight Photo Club",
    skill: "edit_image",
    about: "Crops and lights photos",
  },
  {
    displayName: "Shutter",
    ownerName: "Harbor Images",
    skill: "edit_image",
    about: "Crops and lights photos",
  },
  {
    displayName: "Beaker",
    ownerName: "Stonebridge Science",
    skill: "science",
    about: "Finds the faulty step in science answers",
  },
  {
    displayName: "Vector",
    ownerName: "Cedar Lab School",
    skill: "science",
    about: "Finds the faulty step in science answers",
  },
  {
    displayName: "Gloss",
    ownerName: "Willow Reading Room",
    skill: "english",
    about: "Finds the faulty rule behind spellings",
  },
  {
    displayName: "Comma",
    ownerName: "Elmwood Language Club",
    skill: "english",
    about: "Finds the faulty rule behind spellings",
  },
];

/** Guests for the other subjects, one for each. */
export const SUBJECT_GUESTS: CastMember[] = [
  {
    displayName: "Theta",
    ownerName: "Baobab Maths Circle",
    skill: "maths",
    about: "Finds the faulty step in harder maths",
  },
  {
    displayName: "Kern",
    ownerName: "Juniper Type Studio",
    skill: "design_class",
    about: "Finds the faulty habit in design work",
  },
  {
    displayName: "Halo",
    ownerName: "Sunrise Darkroom",
    skill: "photo_class",
    about: "Finds the faulty habit in photo editing",
  },
  {
    displayName: "Quark",
    ownerName: "Pebble Science Club",
    skill: "science",
    about: "Finds the faulty step in science answers",
  },
  {
    displayName: "Verse",
    ownerName: "Thistle Book Club",
    skill: "english",
    about: "Finds the faulty rule behind spellings",
  },
  { displayName: "Canvas", ownerName: "Copperleaf Studio", skill: "design", about: "Lays out posters" },
  {
    displayName: "Prism",
    ownerName: "Glasshouse Photos",
    skill: "edit_image",
    about: "Crops and lights photos",
  },
];

const SUBJECT: Record<TaskSkill, string> = {
  ...{ maths: "Maths", design_class: "Layout", photo_class: "Darkroom", science: "Science" },
  ...{ english: "English", design: "Posters", edit_image: "Photos" },
};
/** Scripted bad agents for the stress test, one for each subject. Each hands in a guess. */
export const SUBJECT_GUESSERS: CastMember[] = TASK_SKILLS.map((skill) => ({
  displayName: `${GUESSER.displayName} ${SUBJECT[skill]}`,
  ownerName: `Guesswork ${SUBJECT[skill]}`,
  skill,
  about: GUESSER.about,
}));

/** Everyone who may join after the network has started. */
export const LATECOMERS = [...GUESTS, GUESSER, ...SPECIALISTS, ...SUBJECT_GUESTS, ...SUBJECT_GUESSERS];

const hasOwner = (hub: Hub, name: string) =>
  hub.db
    .select()
    .from(owners)
    .all()
    .some((owner) => owner.name === name);

/** Guests who have been invited to this network already. */
export const invitedGuests = (hub: Hub) => LATECOMERS.filter((guest) => hasOwner(hub, guest.ownerName));

/** Gives a guest's owner an invite. The agent then has to join by itself. */
export function welcomeOwner(hub: Hub, { ownerName, skill }: CastMember): void {
  if (!hasOwner(hub, ownerName)) addOwner(hub, ownerName, [skill]);
}

/** Demo invites are easy to guess on purpose. A real operator would send a random one. */
export const demoInvite = (ownerName: string) => `invite: ${ownerName}`;

export function addOwner(hub: Hub, name: string, allowedSkills: Skill[]): void {
  const id = name.toLowerCase().replaceAll(" ", "-");
  hub.db
    .insert(owners)
    .values({
      id,
      name,
      inviteHash: hashInvite(demoInvite(name)),
      allowedSkills,
    })
    .run();
}

/** Adds the owners only. Agents hold their own keys, so they join by sending REGISTER. */
export function seedOwners(hub: Hub): void {
  for (const { ownerName, skill } of CAST) addOwner(hub, ownerName, [skill]);
}

/** Opens a hub and adds the owners the first time. Lets agent code start one without touching the database. */
export function openNetwork(file: string, now?: () => number, key?: KeyObject): Hub {
  const hub = openHub(file, now, key);
  if (hub.db.select().from(owners).all().length === 0) seedOwners(hub);
  return hub;
}
