import type { Cv, SkillCategory } from "../../domain/cv/schema";
import { EntryList } from "./entry-list";
import { TextAreaField, TextField } from "./form-controls";
import { addButtonId, SECTION_IDS } from "./ids";
import type { SectionBaseProps } from "./section-types";
import { SectionShell } from "./section-shell";
import {
  FIELD_LABELS,
  REPEATABLE_SECTION_TEXTS,
  SECTION_TITLES,
  SKILL_HINT,
} from "./texts";
import { skillCategoryTitle } from "./titles";

export interface SkillSectionProps extends SectionBaseProps {
  cv: Cv;
}

/** FR5: skill categories, one skill per line. */
export function SkillSection({
  cv,
  dispatch,
  highlightedTarget,
  confirmingId,
  onAdd,
  onRemove,
  onMove,
  onConfirmingChange,
  registerEntry,
}: SkillSectionProps) {
  function patch(entry: SkillCategory, values: Record<string, unknown>): void {
    dispatch({
      type: "cv/updateEntry",
      section: "skillCategories",
      id: entry.id,
      patch: values,
    });
  }

  return (
    <SectionShell
      id={SECTION_IDS.skills}
      title={SECTION_TITLES.skills}
      addLabel={REPEATABLE_SECTION_TEXTS.skillCategories.add}
      addId={addButtonId("skillCategories")}
      onAdd={onAdd}
    >
      {cv.skillCategories.length === 0 ? (
        <p className="mb-3 text-sm text-ink-muted">
          {REPEATABLE_SECTION_TEXTS.skillCategories.empty}
        </p>
      ) : null}
      <EntryList
        section="skillCategories"
        entries={cv.skillCategories}
        title={skillCategoryTitle}
        confirmingId={confirmingId}
        onRemove={onRemove}
        onMove={onMove}
        onConfirmingChange={onConfirmingChange}
        registerEntry={registerEntry}
      >
        {(entry) => (
          <>
            <TextField
              label={FIELD_LABELS.categoryName}
              value={entry.name}
              onChange={(value) => patch(entry, { name: value })}
            />
            <TextAreaField
              label={FIELD_LABELS.skills}
              hint={SKILL_HINT}
              rows={4}
              value={entry.skills}
              highlighted={highlightedTarget === `skills:${entry.id}`}
              onChange={(value) => patch(entry, { skills: value })}
            />
          </>
        )}
      </EntryList>
    </SectionShell>
  );
}
