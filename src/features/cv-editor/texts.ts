import type { RepeatableSection } from "../../domain/cv/schema";

/** Visible strings of the CV editor, word for word from UX §4.1 / §6. */

export const EDITOR_ARIA_LABEL = "Éditeur du CV";
export const EDITOR_ANNOUNCER_LABEL = "Annonces de l'éditeur";
export const JUMP_TO = "Aller à :";

export const MOVE_UP = "Monter";
export const MOVE_DOWN = "Descendre";
export const REMOVE = "Supprimer";
export const CONFIRM_QUESTION = "Supprimer cette entrée ?";
export const CONFIRM_REMOVE = "Supprimer définitivement";
export const CANCEL = "Annuler";
export const REMOVED_ANNOUNCEMENT = "Entrée supprimée.";

export const SECTION_TITLES = {
  identity: "Identité",
  profile: "Profil",
  experiences: "Expériences",
  educations: "Formations",
  skills: "Compétences",
  languages: "Langues",
  projects: "Projets",
} as const;

export const LINKS_TITLE = "Liens";

export const FIELD_LABELS = {
  fullName: "Nom complet",
  title: "Titre",
  email: "Email",
  phone: "Téléphone",
  city: "Ville",
  summary: "Résumé / accroche",
  position: "Poste",
  company: "Entreprise",
  location: "Lieu",
  description: "Description",
  degree: "Diplôme",
  school: "Établissement",
  honors: "Mention",
  categoryName: "Catégorie (facultatif)",
  skills: "Compétences",
  language: "Langue",
  level: "Niveau",
  projectName: "Nom",
  projectUrl: "Lien (facultatif)",
  projectDescription: "Description",
  linkLabel: "Libellé",
  linkUrl: "Adresse",
} as const;

export const TITLE_HINT = "Ex. : Développeuse full-stack";
export const BULLET_HINT = "Une ligne par puce.";
export const SKILL_HINT = "Une compétence par ligne.";
export const MONTH_LABEL = "Mois";
export const YEAR_LABEL = "Année";
export const START_LEGEND = "Début";
export const END_LEGEND = "Fin";
export const CURRENT_LABEL = "En cours";
export const LEVEL_PLACEHOLDER = "Choisir un niveau";

export const EMAIL_WARNING = "Adresse email incomplète";
export const URL_WARNING = "L'adresse doit commencer par http:// ou https://";
export const DATE_ORDER_WARNING = "La date de fin précède la date de début.";

export interface RepeatableSectionText {
  /** « Ajouter une expérience » */
  add: string;
  /** Helper shown when the section has no entry (UX §4.1.2). */
  empty: string;
  /** Announcement after a successful add. */
  added: string;
  /** Announcement after a successful move. */
  moved: (position: number, total: number) => string;
  /** Header of a blank entry, e.g. « Expérience n° 2 (vide) ». */
  blankTitle: (rank: number) => string;
}

export const REPEATABLE_SECTION_TEXTS: Record<RepeatableSection, RepeatableSectionText> = {
  links: {
    add: "Ajouter un lien",
    empty: "Aucun lien.",
    added: "Lien ajouté.",
    moved: (position, total) => `Lien déplacé en position ${position} sur ${total}.`,
    blankTitle: (rank) => `Lien n° ${rank} (vide)`,
  },
  experiences: {
    add: "Ajouter une expérience",
    empty: "Aucune expérience. Les sections vides n'apparaissent pas sur le CV.",
    added: "Expérience ajoutée.",
    moved: (position, total) => `Expérience déplacée en position ${position} sur ${total}.`,
    blankTitle: (rank) => `Expérience n° ${rank} (vide)`,
  },
  educations: {
    add: "Ajouter une formation",
    empty: "Aucune formation. Les sections vides n'apparaissent pas sur le CV.",
    added: "Formation ajoutée.",
    moved: (position, total) => `Formation déplacée en position ${position} sur ${total}.`,
    blankTitle: (rank) => `Formation n° ${rank} (vide)`,
  },
  skillCategories: {
    add: "Ajouter une catégorie",
    empty: "Aucune catégorie de compétences. Les sections vides n'apparaissent pas sur le CV.",
    added: "Catégorie de compétences ajoutée.",
    moved: (position, total) =>
      `Catégorie de compétences déplacée en position ${position} sur ${total}.`,
    blankTitle: (rank) => `Catégorie n° ${rank} (vide)`,
  },
  languages: {
    add: "Ajouter une langue",
    empty: "Aucune langue. Les sections vides n'apparaissent pas sur le CV.",
    added: "Langue ajoutée.",
    moved: (position, total) => `Langue déplacée en position ${position} sur ${total}.`,
    blankTitle: (rank) => `Langue n° ${rank} (vide)`,
  },
  projects: {
    add: "Ajouter un projet",
    empty: "Aucun projet. Les sections vides n'apparaissent pas sur le CV.",
    added: "Projet ajouté.",
    moved: (position, total) => `Projet déplacé en position ${position} sur ${total}.`,
    blankTitle: (rank) => `Projet n° ${rank} (vide)`,
  },
};

/**
 * Announcement after an accepted proposal.
 *
 * UX is inconsistent: J10.2 says « Proposition acceptée : Résumé mis à jour. »
 * while §4.1.2 and the cv.html mockup say « Résumé mis à jour par une
 * proposition acceptée. ». The J10.2 form is kept because it composes with the
 * target label (Titre, Compétences, Projet…) instead of naming only the summary;
 * the acceptance task must use this wording.
 */
export function acceptedAnnouncement(label: string): string {
  return `Proposition acceptée : ${label} mis à jour.`;
}
