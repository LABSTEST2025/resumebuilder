"use client";

import { useId } from "react";

export interface MonthOption {
  value: string;
  label: string;
}

export interface MonthYearValue {
  /** Two-digit month (`"01"`–`"12"`), or `""` when not set. */
  month: string;
  /** Four-digit year, or `""` when not set. */
  year: string;
}

export interface MonthYearProps {
  /** Fieldset legend, e.g. « Début » (UX §7.4). */
  legend: string;
  /** Label of the month select, e.g. « Mois ». */
  monthLabel: string;
  /** Label of the year select, e.g. « Année ». */
  yearLabel: string;
  value: MonthYearValue;
  onChange: (value: MonthYearValue) => void;
  /** Highest proposed year; defaults to the current year + 5. */
  maxYear?: number;
  /** Lowest proposed year; defaults to 1960. */
  minYear?: number;
  /** Month choices; defaults to the French calendar. */
  months?: readonly MonthOption[];
  disabled?: boolean;
}

export const FRENCH_MONTHS: readonly MonthOption[] = [
  { value: "01", label: "janvier" },
  { value: "02", label: "février" },
  { value: "03", label: "mars" },
  { value: "04", label: "avril" },
  { value: "05", label: "mai" },
  { value: "06", label: "juin" },
  { value: "07", label: "juillet" },
  { value: "08", label: "août" },
  { value: "09", label: "septembre" },
  { value: "10", label: "octobre" },
  { value: "11", label: "novembre" },
  { value: "12", label: "décembre" },
];

const SELECT_CLASSES =
  "w-full rounded-1 border border-line-strong bg-paper px-2 py-1 text-md text-ink disabled:cursor-not-allowed disabled:opacity-50";
const SELECT_LABEL_CLASSES = "text-xs font-semibold text-ink-soft";

/** Month + year selects grouped in a labelled fieldset (UX §4.1.2, §8.4). */
export function MonthYear({
  legend,
  monthLabel,
  yearLabel,
  value,
  onChange,
  maxYear = new Date().getFullYear() + 5,
  minYear = 1960,
  months = FRENCH_MONTHS,
  disabled = false,
}: MonthYearProps) {
  const monthId = useId();
  const yearId = useId();

  const years: number[] = [];
  for (let year = maxYear; year >= minYear; year -= 1) {
    years.push(year);
  }

  return (
    <fieldset className="mb-3 min-w-0 border-0 p-0">
      <legend className="mb-1 p-0 text-xs font-semibold text-ink-soft">{legend}</legend>
      <div className="flex gap-2">
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor={monthId} className={SELECT_LABEL_CLASSES}>
            {monthLabel}
          </label>
          <select
            id={monthId}
            value={value.month}
            disabled={disabled}
            className={SELECT_CLASSES}
            onChange={(event) => onChange({ ...value, month: event.target.value })}
          >
            <option value="">{monthLabel}</option>
            {months.map((month) => (
              <option key={month.value} value={month.value}>
                {month.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor={yearId} className={SELECT_LABEL_CLASSES}>
            {yearLabel}
          </label>
          <select
            id={yearId}
            value={value.year}
            disabled={disabled}
            className={SELECT_CLASSES}
            onChange={(event) => onChange({ ...value, year: event.target.value })}
          >
            <option value="">{yearLabel}</option>
            {years.map((year) => (
              <option key={year} value={String(year)}>
                {year}
              </option>
            ))}
          </select>
        </div>
      </div>
    </fieldset>
  );
}
