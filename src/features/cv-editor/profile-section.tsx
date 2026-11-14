import type { Cv } from "../../domain/cv/schema";
import type { AppAction } from "../../state/types";
import { TextAreaField } from "./form-controls";
import { SECTION_IDS } from "./ids";
import { SectionShell } from "./section-shell";
import { FIELD_LABELS, SECTION_TITLES } from "./texts";

export interface ProfileSectionProps {
  cv: Cv;
  dispatch: (action: AppAction) => void;
  highlightedTarget: string | null;
}

/** FR2: the summary / headline. */
export function ProfileSection({
  cv,
  dispatch,
  highlightedTarget,
}: ProfileSectionProps) {
  return (
    <SectionShell id={SECTION_IDS.profile} title={SECTION_TITLES.profile}>
      <TextAreaField
        label={FIELD_LABELS.summary}
        value={cv.summary}
        rows={5}
        highlighted={highlightedTarget === "summary"}
        onChange={(value) => dispatch({ type: "cv/setSummary", value })}
      />
    </SectionShell>
  );
}
