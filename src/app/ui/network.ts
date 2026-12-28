"use client";

import useSWR, { mutate } from "swr";
import type { AttackResult } from "@/attacks/report";
import type { Op } from "@/core/questions";
import type { Skill, TaskSkill } from "@/core/schemas";
import type { Subject } from "@/core/subjects/boards";
import type { FormulaSkill } from "@/core/subjects/maths";
import type { Lens } from "@/hub/lens";
import type { TeacherView } from "@/hub/view";
import type { Activity } from "@/hub/view-activity";
import type { BoardView } from "@/hub/view-board";
import type { NetworkAgent } from "@/hub/view-network";
import type { TaskView } from "@/hub/view-tasks";
import type { StressResult } from "@/server/stress";

type Job = NonNullable<TeacherView["job"]> & { problem: string | null };
export type State = Omit<TeacherView, "job"> & {
  job: Job | null;
  board: BoardView;
  queue: { id: string; number: number; op: Op }[];
  runningJob: string | null;
  /** The specialist at work on something that is not a maths class. */
  taskNow: { name: string; skill: TaskSkill } | null;
  stamps: StressResult[];
  guests: { name: string; owner: string; skill: Skill; agentId: string | null }[];
  /** The job on screen used saved AI answers. */
  recorded: boolean;
  /** Real AI is available, so new classes can be made. */
  live: boolean;
  running: boolean;
  classes: { number: number; op: Op }[];
};

const STATE = "/api/state";
const TASKS = "/api/tasks";
export const UNREACHABLE = "Homeroom cannot be reached. Check that the server is running.";

async function read<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options).catch(() => {
    throw new Error(UNREACHABLE);
  });
  const data = await response.json().catch(() => ({ error: UNREACHABLE }));
  if (!response.ok) throw new Error(data.error ?? UNREACHABLE);
  return data as T;
}

/** Asks twice a second while agents work, and every two seconds otherwise. */
export const useNetwork = (jobId: string | null = null) =>
  useSWR<State, Error>(jobId ? `${STATE}?job=${jobId}` : STATE, read, {
    keepPreviousData: true,
    refreshInterval: (state) => (state?.running ? 500 : 2000),
    dedupingInterval: 200, // The default of 2 seconds would swallow three polls out of four.
    errorRetryInterval: 2000,
  });

/** The board as one agent sees it. */
export const useLens = (jobId: string | null, agentId: string | null) =>
  useSWR<Lens, Error>(jobId && agentId ? `${STATE}?show=lens&job=${jobId}&agent=${agentId}` : null, read, {
    refreshInterval: 1000,
    dedupingInterval: 200,
  });

const showing = { refreshInterval: 1000, dedupingInterval: 200, errorRetryInterval: 2000 };
export const useAgents = () => useSWR<NetworkAgent[], Error>(`${STATE}?show=network`, read, showing);
export const useActivity = () => useSWR<Activity, Error>(`${STATE}?show=activity`, read, showing);

export type Task = TaskView & { running: boolean; problem: string | null };
export type Topic = { skill: FormulaSkill; level: string; name: string; index: number };
export type Tasks = {
  live: boolean;
  topics: Topic[];
  waiting: { id: string; skill: TaskSkill }[];
  tasks: Task[];
  board: BoardView;
};
export const useTasks = (subject: Subject | null = null) =>
  useSWR<Tasks, Error>(subject ? `${TASKS}?subject=${subject}` : TASKS, read, showing);

/** Runs one attack for real and waits for its result. */
export async function runAttack(name: string): Promise<AttackResult> {
  return read<AttackResult>(`/api/attacks/${name}`, { method: "POST" });
}

type Path =
  | "/api/jobs"
  | "/api/classes"
  | "/api/control"
  | "/api/ask"
  | "/api/invite"
  | "/api/rule"
  | "/api/stress"
  | "/api/tasks"
  | "/api/taste";
type Sent<T> = { data: T; problem: null } | { data: null; problem: string };

/** Sends one action, then shows the result at once. Gives back the answer, or a problem to show. */
export async function send<T>(path: Path, body: object): Promise<Sent<T>> {
  try {
    const headers = { "content-type": "application/json" };
    const data = await read<T>(path, { method: "POST", headers, body: JSON.stringify(body) });
    await mutate((key) => typeof key === "string" && (key.startsWith(STATE) || key.startsWith(TASKS)));
    return { data, problem: null };
  } catch (error) {
    return { data: null, problem: error instanceof Error ? error.message : UNREACHABLE };
  }
}

export const act = async (path: Path, body: object): Promise<string | null> =>
  (await send(path, body)).problem;
