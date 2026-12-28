"use client";

import { useEffect, useRef, useState } from "react";

/** Work in progress, kept by this browser and sent nowhere. Photos are too large for simpler storage. */
const NAME = "homeroom-drafts";

function use<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((done, fail) => {
    const opening = indexedDB.open(NAME, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(NAME);
    opening.onerror = () => fail(opening.error);
    opening.onsuccess = () => {
      const work = opening.result.transaction(NAME, mode);
      const request = act(work.objectStore(NAME));
      work.oncomplete = () => done(request.result);
      work.onerror = () => fail(work.error);
      work.onabort = () => fail(work.error);
      // Closes once the work above has finished.
      opening.result.close();
    };
  });
}

export const keepDraft = (key: string, value: unknown) => use("readwrite", (store) => store.put(value, key));
export const dropDraft = (key: string) => use("readwrite", (store) => store.delete(key));
/** Null when there is none, or when this browser keeps nothing. */
export const readDraft = <T>(key: string): Promise<T | null> =>
  use<T | undefined>("readonly", (store) => store.get(key)).then(
    (found) => found ?? null,
    () => null,
  );

const PAUSE_MS = 250;

/** Keeps `value` a moment after each change. False means the browser would not. */
export function useKept(key: string, value: unknown): boolean {
  const [kept, setKept] = useState(true);
  const first = useRef(JSON.stringify(value));
  const text = JSON.stringify(value);
  useEffect(() => {
    if (text === first.current) return; // Nothing has been changed yet.
    first.current = "";
    const later = setTimeout(() => {
      keepDraft(key, JSON.parse(text)).then(
        () => setKept(true),
        () => setKept(false),
      );
    }, PAUSE_MS);
    return () => clearTimeout(later);
  }, [key, text]);
  return kept;
}

/** Says where the work is, which matters on a shared school computer. */
export const KEPT = "Your work is kept in this browser until you remove it.";
export const NOT_KEPT = "This browser cannot keep your work, so download it before you leave.";
