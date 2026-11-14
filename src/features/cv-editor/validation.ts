import type { MonthYear } from "../../domain/cv/schema";
import { EMAIL_WARNING, URL_WARNING } from "./texts";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_PATTERN = /^https?:\/\/\S+$/i;

/** Non-blocking email warning (UX §4.1.2). Empty values are never invalid. */
export function emailWarning(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0 || EMAIL_PATTERN.test(trimmed)) {
    return undefined;
  }
  return EMAIL_WARNING;
}

/** Non-blocking HTTP(S) URL warning (UX §4.1.2). Empty values are never invalid. */
export function urlWarning(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0 || URL_PATTERN.test(trimmed)) {
    return undefined;
  }
  return URL_WARNING;
}

function monthIndex(date: MonthYear): number {
  return Number(date.year) * 12 + Number(date.month);
}

/**
 * True only when both dates are complete and the end precedes the start. A
 * partial date is treated as absent (architecture §5), so it never warns.
 */
export function isEndBeforeStart(start: MonthYear, end: MonthYear): boolean {
  if (start.month === "" || start.year === "" || end.month === "" || end.year === "") {
    return false;
  }
  return monthIndex(end) < monthIndex(start);
}
