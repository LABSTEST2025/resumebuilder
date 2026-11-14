"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Returns `value`, but never changes the returned value more than once per
 * `intervalMs` (UX §4.0: the save indicator must not blink on every keystroke).
 * The first change is applied immediately; later changes wait for the end of
 * the current window.
 */
export function useThrottledValue<T>(value: T, intervalMs: number): T {
  const [displayed, setDisplayed] = useState(value);
  const lastUpdate = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (value === displayed) {
      return;
    }

    const now = Date.now();
    const elapsed = now - lastUpdate.current;
    if (elapsed >= intervalMs) {
      lastUpdate.current = now;
      setDisplayed(value);
      return;
    }

    if (timer.current !== null) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(() => {
      lastUpdate.current = Date.now();
      setDisplayed(value);
      timer.current = null;
    }, intervalMs - elapsed);

    return () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };
  }, [value, displayed, intervalMs]);

  return displayed;
}
