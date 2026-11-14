/** Every visible string of the S0 shell, word for word from UX §4.0 / §6.2. */

export const APP_NAME = "Atelier CV";

export const TABS_LABEL = "Espaces de travail";
export const TAB_CV = "CV";
export const TAB_OFFER = "Offre";
export const OFFER_BADGE = "1 offre";
/**
 * Accessible name while an offer is active. It quotes the visible badge
 * (« 1 offre ») in the same order as the rendered text, then the UX §4.0
 * phrase « une offre active »: WCAG 2.5.3 (axe `label-content-name-mismatch`)
 * requires the visible label to be contained in the accessible name.
 */
export const OFFER_TAB_ACTIVE_LABEL = "Offre, 1 offre, une offre active";

export const SKIP_TO_ASSISTANT = "Aller à l'assistant";
export const SKIP_TO_MAIN = "Aller au contenu";

export const SAVE_SAVED_TEXT = "Enregistré dans ce navigateur";
export const SAVE_ERROR_TEXT = "Non enregistré";

export const CORRUPT_TITLE = "Données réinitialisées";
export const CORRUPT_TEXT =
  "Les données enregistrées dans ce navigateur étaient illisibles : l'application repart d'un CV vide et sans offre.";
export const CLOSE_LABEL = "Fermer";

export const SAVE_ERROR_TITLE = "Enregistrement impossible";
export const SAVE_ERROR_BANNER_TEXT =
  "Ce navigateur refuse l'enregistrement local : vos modifications seront perdues au rechargement. Exportez votre CV en PDF pour le conserver.";

export const ASSISTANT = "Assistant";
export const HIDE_ASSISTANT = "Masquer l'assistant";
export const SHOW_ASSISTANT = "Afficher l'assistant";
