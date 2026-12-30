"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

const KEY = "buildersbay:upvotes";
const listeners = new Set<() => void>();
let memory = "[]"; // fallback when storage is blocked or full

function read(): string {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function parse(raw: string): Set<string> {
  try {
    const value: unknown = JSON.parse(raw);
    return new Set(Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // sync across tabs
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Upvotes are stored per browser until there is a backend. */
export function useUpvotes() {
  const raw = useSyncExternalStore(subscribe, read, () => "[]");
  const upvoted = useMemo(() => parse(raw), [raw]);

  const toggle = useCallback((id: string) => {
    const next = parse(read());
    if (!next.delete(id)) next.add(id);
    memory = JSON.stringify([...next]);
    try {
      window.localStorage.setItem(KEY, memory);
    } catch {
      // keep the in-memory value
    }
    listeners.forEach((listener) => listener());
  }, []);

  return { upvoted, toggle };
}
