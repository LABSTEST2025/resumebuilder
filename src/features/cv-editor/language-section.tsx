import {
  LANGUAGE_LEVEL_LABELS,
  LANGUAGE_LEVELS,
  type Cv,
  type Language,
} from "../../domain/cv/schema";
import { EntryList } from "./entry-list";
import { SelectField, TextField } from "./form-controls";
import { addButtonId, SECTION_IDS } from "./ids";
import type { SectionBaseProps } from "./section-types";
import { SectionShell } from "./section-shell";
import {
  FIELD_LABELS,
  LEVEL_PLACEHOLDER,
  REPEATABLE_SECTION_TEXTS,
  SECTION_TITLES,
} from "./texts";
import { languageTitle } from "./titles";

export interface LanguageSectionProps extends SectionBaseProps {
  cv: Cv;
}

/** FR6: languages with a CEFR level list. */
export function LanguageSection({
  cv,
  dispatch,
  confirmingId,
  onAdd,
  onRemove,
  onMove,
  onConfirmingChange,
  registerEntry,
}: LanguageSectionProps) {
  function patch(entry: Language, values: Record<string, unknown>): void {
    dispatch({
      type: "cv/updateEntry",
      section: "languages",
      id: entry.id,
      patch: values,
    });
  }

  return (
    <SectionShell
      id={SECTION_IDS.languages}
      title={SECTION_TITLES.languages}
      addLabel={REPEATABLE_SECTION_TEXTS.languages.add}
      addId={addButtonId("languages")}
      onAdd={onAdd}
    >
      {cv.languages.length === 0 ? (
        <p className="mb-3 text-sm text-ink-muted">{REPEATABLE_SECTION_TEXTS.languages.empty}</p>
      ) : null}
      <EntryList
        section="languages"
        entries={cv.languages}
        title={languageTitle}
        confirmingId={confirmingId}
        onRemove={onRemove}
        onMove={onMove}
        onConfirmingChange={onConfirmingChange}
        registerEntry={registerEntry}
      >
        {(entry) => (
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label={FIELD_LABELS.language}
              value={entry.language}
              onChange={(value) => patch(entry, { language: value })}
            />
            <SelectField
              label={FIELD_LABELS.level}
              value={entry.level}
              onChange={(value) => patch(entry, { level: value })}
            >
              {LANGUAGE_LEVELS.map((level) => (
                <option key={level === "" ? "empty" : level} value={level}>
                  {level === "" ? LEVEL_PLACEHOLDER : LANGUAGE_LEVEL_LABELS[level]}
                </option>
              ))}
            </SelectField>
          </div>
        )}
      </EntryList>
    </SectionShell>
  );
}
