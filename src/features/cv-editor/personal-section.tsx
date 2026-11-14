import type { Cv } from "../../domain/cv/schema";
import { EntryList } from "./entry-list";
import { TextField } from "./form-controls";
import { addButtonId, SECTION_IDS } from "./ids";
import type { SectionBaseProps } from "./section-types";
import { SectionShell } from "./section-shell";
import {
  FIELD_LABELS,
  LINKS_TITLE,
  REPEATABLE_SECTION_TEXTS,
  SECTION_TITLES,
  TITLE_HINT,
} from "./texts";
import { linkTitle } from "./titles";
import { emailWarning, urlWarning } from "./validation";

export interface PersonalSectionProps extends SectionBaseProps {
  cv: Cv;
}

/** FR1: identity fields plus the repeatable links list. */
export function PersonalSection({
  cv,
  dispatch,
  highlightedTarget,
  confirmingId,
  onAdd,
  onRemove,
  onMove,
  onConfirmingChange,
  registerEntry,
}: PersonalSectionProps) {
  const { personal } = cv;

  return (
    <SectionShell
      id={SECTION_IDS.identity}
      title={SECTION_TITLES.identity}
      addLabel={REPEATABLE_SECTION_TEXTS.links.add}
      addId={addButtonId("links")}
      onAdd={onAdd}
    >
      <TextField
        label={FIELD_LABELS.fullName}
        value={personal.fullName}
        onChange={(value) => dispatch({ type: "cv/setPersonalField", field: "fullName", value })}
      />
      <TextField
        label={FIELD_LABELS.title}
        hint={TITLE_HINT}
        value={personal.title}
        highlighted={highlightedTarget === "title"}
        onChange={(value) => dispatch({ type: "cv/setPersonalField", field: "title", value })}
      />
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label={FIELD_LABELS.email}
          type="email"
          value={personal.email}
          message={emailWarning(personal.email)}
          onChange={(value) => dispatch({ type: "cv/setPersonalField", field: "email", value })}
        />
        <TextField
          label={FIELD_LABELS.phone}
          type="tel"
          value={personal.phone}
          onChange={(value) => dispatch({ type: "cv/setPersonalField", field: "phone", value })}
        />
      </div>
      <TextField
        label={FIELD_LABELS.city}
        value={personal.city}
        onChange={(value) => dispatch({ type: "cv/setPersonalField", field: "city", value })}
      />

      <h3 className="mb-2 mt-4 text-sm font-semibold text-ink">{LINKS_TITLE}</h3>
      {personal.links.length === 0 ? (
        <p className="mb-3 text-sm text-ink-muted">{REPEATABLE_SECTION_TEXTS.links.empty}</p>
      ) : null}
      <EntryList
        section="links"
        entries={personal.links}
        title={linkTitle}
        confirmingId={confirmingId}
        onRemove={onRemove}
        onMove={onMove}
        onConfirmingChange={onConfirmingChange}
        registerEntry={registerEntry}
      >
        {(entry) => (
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label={FIELD_LABELS.linkLabel}
              value={entry.label}
              onChange={(value) =>
                dispatch({
                  type: "cv/updateEntry",
                  section: "links",
                  id: entry.id,
                  patch: { label: value },
                })
              }
            />
            <TextField
              label={FIELD_LABELS.linkUrl}
              type="url"
              value={entry.url}
              message={urlWarning(entry.url)}
              onChange={(value) =>
                dispatch({
                  type: "cv/updateEntry",
                  section: "links",
                  id: entry.id,
                  patch: { url: value },
                })
              }
            />
          </div>
        )}
      </EntryList>
    </SectionShell>
  );
}
