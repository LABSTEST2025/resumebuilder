import { MonthYear, type MonthYearValue } from "../../components/ui";
import type { Cv, Education } from "../../domain/cv/schema";
import { EntryList } from "./entry-list";
import { TextField } from "./form-controls";
import { addButtonId, SECTION_IDS } from "./ids";
import type { SectionBaseProps } from "./section-types";
import { SectionShell } from "./section-shell";
import {
  DATE_ORDER_WARNING,
  END_LEGEND,
  FIELD_LABELS,
  MONTH_LABEL,
  REPEATABLE_SECTION_TEXTS,
  SECTION_TITLES,
  START_LEGEND,
  YEAR_LABEL,
} from "./texts";
import { educationTitle } from "./titles";
import { isEndBeforeStart } from "./validation";

export interface EducationSectionProps extends SectionBaseProps {
  cv: Cv;
  maxYear: number;
}

/** FR4: educations with start/end dates and an optional honors field. */
export function EducationSection({
  cv,
  dispatch,
  maxYear,
  confirmingId,
  onAdd,
  onRemove,
  onMove,
  onConfirmingChange,
  registerEntry,
}: EducationSectionProps) {
  function patch(entry: Education, values: Record<string, unknown>): void {
    dispatch({
      type: "cv/updateEntry",
      section: "educations",
      id: entry.id,
      patch: values,
    });
  }

  return (
    <SectionShell
      id={SECTION_IDS.educations}
      title={SECTION_TITLES.educations}
      addLabel={REPEATABLE_SECTION_TEXTS.educations.add}
      addId={addButtonId("educations")}
      onAdd={onAdd}
    >
      {cv.educations.length === 0 ? (
        <p className="mb-3 text-sm text-ink-muted">{REPEATABLE_SECTION_TEXTS.educations.empty}</p>
      ) : null}
      <EntryList
        section="educations"
        entries={cv.educations}
        title={educationTitle}
        confirmingId={confirmingId}
        onRemove={onRemove}
        onMove={onMove}
        onConfirmingChange={onConfirmingChange}
        registerEntry={registerEntry}
      >
        {(entry) => (
          <>
            <TextField
              label={FIELD_LABELS.degree}
              value={entry.degree}
              onChange={(value) => patch(entry, { degree: value })}
            />
            <TextField
              label={FIELD_LABELS.school}
              value={entry.school}
              onChange={(value) => patch(entry, { school: value })}
            />
            <MonthYear
              legend={START_LEGEND}
              monthLabel={MONTH_LABEL}
              yearLabel={YEAR_LABEL}
              maxYear={maxYear}
              value={entry.start}
              onChange={(value: MonthYearValue) => patch(entry, { start: value })}
            />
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
            <TextField
              label={FIELD_LABELS.honors}
              value={entry.honors}
              onChange={(value) => patch(entry, { honors: value })}
            />
          </>
        )}
      </EntryList>
    </SectionShell>
  );
}
