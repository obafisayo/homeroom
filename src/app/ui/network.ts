"use client";

import useSWR, { mutate } from "swr";
import type { AttackResult } from "@/attacks/report";
import type { Op } from "@/core/questions";
import type { ClassTable, TeacherView } from "@/hub/view";
import type { Activity } from "@/hub/view-activity";
import type { NetworkAgent } from "@/hub/view-network";

export type State = TeacherView & {
  recorded: boolean;
  running: boolean;
  problem: string | null;
  classes: { number: number; op: Op }[];
};

const STATE = "/api/state";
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
export const useNetwork = () =>
  useSWR<State, Error>(STATE, read, {
    refreshInterval: (state) => (state?.running ? 500 : 2000),
    dedupingInterval: 200, // The default of 2 seconds would swallow three polls out of four.
    errorRetryInterval: 2000,
  });

export const useClass = (classNumber: number | null) =>
  useSWR<ClassTable, Error>(classNumber === null ? null : `${STATE}?class=${classNumber}`, read, {
    revalidateOnFocus: false,
  });

const showing = { refreshInterval: 1000, dedupingInterval: 200, errorRetryInterval: 2000 };
export const useAgents = () => useSWR<NetworkAgent[], Error>(`${STATE}?show=network`, read, showing);
export const useActivity = () => useSWR<Activity, Error>(`${STATE}?show=activity`, read, showing);

/** Runs one attack for real and waits for its result. */
export async function runAttack(name: string): Promise<AttackResult> {
  return read<AttackResult>(`/api/attacks/${name}`, { method: "POST" });
}

/** Sends one action, then shows the result at once. Returns a problem to show, or null. */
export async function act(path: "/api/jobs" | "/api/control", body: object): Promise<string | null> {
  try {
    const headers = { "content-type": "application/json" };
    await read(path, { method: "POST", headers, body: JSON.stringify(body) });
    await Promise.all([STATE, `${STATE}?show=network`, `${STATE}?show=activity`].map((key) => mutate(key)));
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : UNREACHABLE;
  }
}
