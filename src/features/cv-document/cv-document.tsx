import { memo } from "react";

import { isEntryBlank } from "../../domain/cv/blank";
import { formatDateRange, formatLink, withoutProtocol } from "../../domain/cv/format";
import { splitLines } from "../../domain/cv/lines";
import type {
  Cv,
  Education,
  Experience,
  Language,
  Personal,
  Project,
  SkillCategory,
} from "../../domain/cv/schema";
import { formatLanguageLine } from "./format-language-line";

export interface CvDocumentProps {
  cv: Cv;
  /**
   * Proposal target just accepted (FR23), e.g. `"summary"` or
   * `"experience:<id>"`. Only the matching block gets the highlight class; the
   * document stays pure and the PDF never passes this prop.
   */
  highlight?: string | null;
}

const HIGHLIGHT_CLASS = "cv-highlight";

function classes(base: string, highlighted: boolean): string {
  return highlighted ? `${base} ${HIGHLIGHT_CLASS}` : base;
}

const SECTION_TITLES = {
  summary: "Profil",
  experiences: "Expériences",
  educations: "Formations",
  skills: "Compétences",
  languages: "Langues",
  projects: "Projets",
} as const;

/** Splits a textarea-like value into paragraphs on blank lines. */
export function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n+/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
}

function joinParts(parts: readonly string[], separator: string): string {
  return parts.filter((part) => part.length > 0).join(separator);
}

function SectionTitle({ children }: { children: string }) {
  return (
    <h2 className="cv-h" data-block data-keep-with-next="">
      {children}
    </h2>
  );
}

const CvHeader = memo(function CvHeader({
  personal,
  highlight,
}: {
  personal: Personal;
  highlight?: string | null;
}) {
  const fullName = personal.fullName.trim();
  const title = personal.title.trim();
  const contact = joinParts(
    [
      personal.email.trim(),
      personal.phone.trim(),
      personal.city.trim(),
      ...personal.links
        .filter((link) => !isEntryBlank("links", link))
        .map((link) => formatLink(link)),
    ],
    " | ",
  );

  if (fullName.length === 0 && title.length === 0 && contact.length === 0) {
    return null;
  }

  return (
    <header className="cv-header" data-block>
      {fullName.length > 0 ? <p className="cv-name">{fullName}</p> : null}
      {title.length > 0 ? (
        <p className={classes("cv-title", highlight === "title")}>{title}</p>
      ) : null}
      {contact.length > 0 ? <p className="cv-contact">{contact}</p> : null}
    </header>
  );
});

const CvSummary = memo(function CvSummary({
  summary,
  highlight,
}: {
  summary: string;
  highlight?: string | null;
}) {
  const paragraphs = splitParagraphs(summary);
  if (paragraphs.length === 0) {
    return null;
  }

  return (
    <>
      <SectionTitle>{SECTION_TITLES.summary}</SectionTitle>
      {paragraphs.map((paragraph, index) => (
        <p className={classes("cv-p", highlight === "summary")} data-block key={index}>
          {paragraph}
        </p>
      ))}
    </>
  );
});

function ExperienceEntry({ entry, highlighted }: { entry: Experience; highlighted: boolean }) {
  const position = entry.position.trim();
  const dates = formatDateRange(entry.start, entry.end, entry.current);
  const company = joinParts([entry.company.trim(), entry.location.trim()], ", ");
  const bullets = splitLines(entry.description);
  const hasHeading = position.length > 0 || dates.length > 0;
  const hasHeader = hasHeading || company.length > 0;

  return (
    <div className="cv-entry">
      {/* Architecture §7.8: position + dates + company is ONE indivisible
          block, kept with the first bullet. */}
      {hasHeader ? (
        <div data-block data-keep-with-next={bullets.length > 0 ? "" : undefined}>
          {hasHeading ? (
            <div className="cv-line">
              <strong>{position}</strong>
              {dates.length > 0 ? <span>{dates}</span> : null}
            </div>
          ) : null}
          {company.length > 0 ? <p className="cv-sub">{company}</p> : null}
        </div>
      ) : null}
      {bullets.map((bullet, index) => (
        <p className={classes("cv-bullet", highlighted)} data-block key={index}>
          {bullet}
        </p>
      ))}
    </div>
  );
}

const CvExperiences = memo(function CvExperiences({
  entries,
  highlight,
}: {
  entries: Experience[];
  highlight?: string | null;
}) {
  const visible = entries.filter((entry) => !isEntryBlank("experiences", entry));
  if (visible.length === 0) {
    return null;
  }

  return (
    <>
      <SectionTitle>{SECTION_TITLES.experiences}</SectionTitle>
      {visible.map((entry) => (
        <ExperienceEntry
          entry={entry}
          highlighted={highlight === `experience:${entry.id}`}
          key={entry.id}
        />
      ))}
    </>
  );
});

function EducationEntry({ entry }: { entry: Education }) {
  const degree = entry.degree.trim();
  const dates = formatDateRange(entry.start, entry.end, false);
  const school = entry.school.trim();
  const honors = entry.honors.trim();
  const hasHeading = degree.length > 0 || dates.length > 0;
  const hasHeader = hasHeading || school.length > 0;

  return (
    <div className="cv-entry">
      {/* Architecture §7.8: degree + dates + school is one indivisible block. */}
      {hasHeader ? (
        <div data-block data-keep-with-next={honors.length > 0 ? "" : undefined}>
          {hasHeading ? (
            <div className="cv-line">
              <strong>{degree}</strong>
              {dates.length > 0 ? <span>{dates}</span> : null}
            </div>
          ) : null}
          {school.length > 0 ? <p className="cv-sub">{school}</p> : null}
        </div>
      ) : null}
      {honors.length > 0 ? (
        <p className="cv-p" data-block>{`Mention : ${honors}`}</p>
      ) : null}
    </div>
  );
}

const CvEducations = memo(function CvEducations({ entries }: { entries: Education[] }) {
  const visible = entries.filter((entry) => !isEntryBlank("educations", entry));
  if (visible.length === 0) {
    return null;
  }

  return (
    <>
      <SectionTitle>{SECTION_TITLES.educations}</SectionTitle>
      {visible.map((entry) => (
        <EducationEntry entry={entry} key={entry.id} />
      ))}
    </>
  );
});

function skillLine(category: SkillCategory) {
  const name = category.name.trim();
  const skills = splitLines(category.skills).join(", ");

  if (name.length > 0 && skills.length > 0) {
    return (
      <>
        <strong>{name}</strong>
        {` : ${skills}`}
      </>
    );
  }
  return name.length > 0 ? <strong>{name}</strong> : skills;
}

const CvSkills = memo(function CvSkills({
  categories,
  highlight,
}: {
  categories: SkillCategory[];
  highlight?: string | null;
}) {
  const visible = categories.filter((category) => !isEntryBlank("skillCategories", category));
  if (visible.length === 0) {
    return null;
  }

  return (
    <>
      <SectionTitle>{SECTION_TITLES.skills}</SectionTitle>
      {visible.map((category) => (
        <p
          className={classes("cv-p", highlight === `skills:${category.id}`)}
          data-block
          key={category.id}
        >
          {skillLine(category)}
        </p>
      ))}
    </>
  );
});

const CvLanguages = memo(function CvLanguages({ languages }: { languages: Language[] }) {
  const line = formatLanguageLine(languages);
  if (line.length === 0) {
    return null;
  }

  return (
    <>
      <SectionTitle>{SECTION_TITLES.languages}</SectionTitle>
      <p className="cv-p" data-block>
        {line}
      </p>
    </>
  );
});

function ProjectEntry({ entry, highlighted }: { entry: Project; highlighted: boolean }) {
  const name = entry.name.trim();
  const link = withoutProtocol(entry.url);
  const title = name.length > 0 ? (link.length > 0 ? `${name} – ${link}` : name) : link;
  const paragraphs = splitParagraphs(entry.description);

  return (
    <div className="cv-entry">
      {title.length > 0 ? (
        <div
          className="cv-line"
          data-block
          data-keep-with-next={paragraphs.length > 0 ? "" : undefined}
        >
          <strong>{title}</strong>
        </div>
      ) : null}
      {paragraphs.map((paragraph, index) => (
        <p className={classes("cv-p", highlighted)} data-block key={index}>
          {paragraph}
        </p>
      ))}
    </div>
  );
}

const CvProjects = memo(function CvProjects({
  entries,
  highlight,
}: {
  entries: Project[];
  highlight?: string | null;
}) {
  const visible = entries.filter((entry) => !isEntryBlank("projects", entry));
  if (visible.length === 0) {
    return null;
  }

  return (
    <>
      <SectionTitle>{SECTION_TITLES.projects}</SectionTitle>
      {visible.map((entry) => (
        <ProjectEntry
          entry={entry}
          highlighted={highlight === `project:${entry.id}`}
          key={entry.id}
        />
      ))}
    </>
  );
});

/**
 * The one CV renderer (FR11 fidelity): a pure component used both by the live
 * preview and by the server PDF. It has no state, no `"use client"` and only
 * receives the CV as a prop (architecture §3.1 T-DOC).
 *
 * Every indivisible unit carries `data-block` and headings / entry headers
 * carry `data-keep-with-next`, so the preview pagination and Chromium's print
 * layout apply the same rules (architecture §7.8).
 */
export function CvDocument({ cv, highlight = null }: CvDocumentProps) {
  return (
    <div className="cv-document">
      <CvHeader personal={cv.personal} highlight={highlight} />
      <CvSummary summary={cv.summary} highlight={highlight} />
      <CvExperiences entries={cv.experiences} highlight={highlight} />
      <CvEducations entries={cv.educations} />
      <CvSkills categories={cv.skillCategories} highlight={highlight} />
      <CvLanguages languages={cv.languages} />
      <CvProjects entries={cv.projects} highlight={highlight} />
    </div>
  );
}
