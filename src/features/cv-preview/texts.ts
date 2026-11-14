/** Visible strings of the CV preview, word for word from UX §4.1.3 / §4.1.4. */

export const PREVIEW_TITLE = "Aperçu A4";
export const EXPORT_LABEL = "Exporter en PDF";
export const EXPORT_BUSY_LABEL = "Export en cours…";
export const EXPORT_EMPTY_TEXT = "Le CV est vide : rien à exporter.";
export const EXPORT_ERROR_TEXT =
  "L'export a échoué. Réessayez ; si le problème persiste, relancez l'application.";
export const EMPTY_PREVIEW_TEXT =
  "Votre CV apparaîtra ici au fil de la saisie. Commencez par votre nom et votre titre.";

export function exportDoneText(fileName: string): string {
  return `PDF téléchargé : ${fileName}`;
}

export function pageCountLabel(count: number): string {
  return count > 1 ? `${count} pages` : "1 page";
}

export function pageCaption(page: number, count: number): string {
  return `Page ${page} sur ${count}`;
}
