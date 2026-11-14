import { MonthYear, type MonthYearValue } from "../../components/ui";
import type { Cv, Experience } from "../../domain/cv/schema";
import { EntryList } from "./entry-list";
import { TextAreaField, TextField } from "./form-controls";
import { addButtonId, SECTION_IDS } from "./ids";
import type { SectionBaseProps } from "./section-types";
import { SectionShell } from "./section-shell";
import {
  BULLET_HINT,
  CURRENT_LABEL,
  DATE_ORDER_WARNING,
  END_LEGEND,
  FIELD_LABELS,
  MONTH_LABEL,
  REPEATABLE_SECTION_TEXTS,
  SECTION_TITLES,
  START_LEGEND,
  YEAR_LABEL,
} from "./texts";
import { experienceTitle } from "./titles";
import { isEndBeforeStart } from "./validation";

export interface ExperienceSectionProps extends SectionBaseProps {
  cv: Cv;
  maxYear: number;
}

/** FR3: experiences with start/end month-year fields and an « En cours » switch. */
export function ExperienceSection({
  cv,
  dispatch,
  highlightedTarget,
  maxYear,
  confirmingId,
  onAdd,
  onRemove,
  onMove,
  onConfirmingChange,
  registerEntry,
}: ExperienceSectionProps) {
  function patch(entry: Experience, values: Record<string, unknown>): void {
    dispatch({
      type: "cv/updateEntry",
      section: "experiences",
      id: entry.id,
      patch: values,
    });
  }

  return (
    <SectionShell
      id={SECTION_IDS.experiences}
      title={SECTION_TITLES.experiences}
      addLabel={REPEATABLE_SECTION_TEXTS.experiences.add}
      addId={addButtonId("experiences")}
      onAdd={onAdd}
    >
      {cv.experiences.length === 0 ? (
        <p className="mb-3 text-sm text-ink-muted">{REPEATABLE_SECTION_TEXTS.experiences.empty}</p>
      ) : null}
      <EntryList
        section="experiences"
        entries={cv.experiences}
        title={experienceTitle}
        confirmingId={confirmingId}
        onRemove={onRemove}
        onMove={onMove}
        onConfirmingChange={onConfirmingChange}
        registerEntry={registerEntry}
      >
        {(entry) => (
          <>
            <TextField
              label={FIELD_LABELS.position}
              value={entry.position}
              onChange={(value) => patch(entry, { position: value })}
            />
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label={FIELD_LABELS.company}
                value={entry.company}
                onChange={(value) => patch(entry, { company: value })}
              />
              <TextField
                label={FIELD_LABELS.location}
                value={entry.location}
                onChange={(value) => patch(entry, { location: value })}
              />
            </div>

            <MonthYear
              legend={START_LEGEND}
              monthLabel={MONTH_LABEL}
              yearLabel={YEAR_LABEL}
              maxYear={maxYear}
              value={entry.start}
              onChange={(value: MonthYearValue) => patch(entry, { start: value })}
            />

            <label className="mb-3 flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={entry.current}
                onChange={(event) => patch(entry, { current: event.target.checked })}
              />
              {CURRENT_LABEL}
            </label>

            {entry.current ? null : (
              <>
                <MonthYear
                  legend={END_LEGEND}
                  monthLabel={MONTH_LABEL}
                  yearLabel={YEAR_LABEL}
                  maxYear={maxYear}
                  value={entry.end}
                  onChange={(value: MonthYearValue) => patch(entry, { end: value })}
                />
                {isEndBeforeStart(entry.start, entry.end) ? (
                  <p className="-mt-2 mb-3 text-xs text-warn">{DATE_ORDER_WARNING}</p>
                ) : null}
              </>
            )}

            <TextAreaField
              label={FIELD_LABELS.description}
              hint={BULLET_HINT}
              rows={4}
              value={entry.description}
              highlighted={highlightedTarget === `experience:${entry.id}`}
              onChange={(value) => patch(entry, { description: value })}
            />
          </>
        )}
      </EntryList>
    </SectionShell>
  );
}
