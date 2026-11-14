"use client";

import { useSyncExternalStore } from "react";

/** UX §4.0: at 1280 px and above the assistant is docked, below it is a drawer. */
const WIDE_QUERY = "(min-width: 1280px)";

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const query = window.matchMedia(WIDE_QUERY);
  query.addEventListener("change", callback);
  return () => {
    query.removeEventListener("change", callback);
  };
}

function getSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true;
  }
  return window.matchMedia(WIDE_QUERY).matches;
}

/** The server has no viewport: assume the reference 1280 px layout. */
function getServerSnapshot(): boolean {
  return true;
}

export function useIsWide(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
