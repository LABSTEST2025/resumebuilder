import type { Cv, Project } from "../../domain/cv/schema";
import { EntryList } from "./entry-list";
import { TextAreaField, TextField } from "./form-controls";
import { addButtonId, SECTION_IDS } from "./ids";
import type { SectionBaseProps } from "./section-types";
import { SectionShell } from "./section-shell";
import { FIELD_LABELS, REPEATABLE_SECTION_TEXTS, SECTION_TITLES } from "./texts";
import { projectTitle } from "./titles";
import { urlWarning } from "./validation";

export interface ProjectSectionProps extends SectionBaseProps {
  cv: Cv;
}

/** FR7: projects with an optional link and a description. */
export function ProjectSection({
  cv,
  dispatch,
  highlightedTarget,
  confirmingId,
  onAdd,
  onRemove,
  onMove,
  onConfirmingChange,
  registerEntry,
}: ProjectSectionProps) {
  function patch(entry: Project, values: Record<string, unknown>): void {
    dispatch({
      type: "cv/updateEntry",
      section: "projects",
      id: entry.id,
      patch: values,
    });
  }

  return (
    <SectionShell
      id={SECTION_IDS.projects}
      title={SECTION_TITLES.projects}
      addLabel={REPEATABLE_SECTION_TEXTS.projects.add}
      addId={addButtonId("projects")}
      onAdd={onAdd}
    >
      {cv.projects.length === 0 ? (
        <p className="mb-3 text-sm text-ink-muted">{REPEATABLE_SECTION_TEXTS.projects.empty}</p>
      ) : null}
      <EntryList
        section="projects"
        entries={cv.projects}
        title={projectTitle}
        confirmingId={confirmingId}
        onRemove={onRemove}
        onMove={onMove}
        onConfirmingChange={onConfirmingChange}
        registerEntry={registerEntry}
      >
        {(entry) => (
          <>
            <TextField
              label={FIELD_LABELS.projectName}
              value={entry.name}
              onChange={(value) => patch(entry, { name: value })}
            />
            <TextField
              label={FIELD_LABELS.projectUrl}
              type="url"
              value={entry.url}
              message={urlWarning(entry.url)}
              onChange={(value) => patch(entry, { url: value })}
            />
            <TextAreaField
              label={FIELD_LABELS.projectDescription}
              rows={4}
              value={entry.description}
              highlighted={highlightedTarget === `project:${entry.id}`}
              onChange={(value) => patch(entry, { description: value })}
            />
          </>
        )}
      </EntryList>
    </SectionShell>
  );
}
