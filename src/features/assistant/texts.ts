import type { CopilotChatLabels } from "@copilotkit/react-core/v2";

import type { ActiveOffer } from "../../domain/offer/schema";

/** Welcome message imposed by UX §4.3.2. */
export const ASSISTANT_WELCOME_MESSAGE =
  "Je lis votre CV et l'offre active. Je peux comparer les deux et proposer des reformulations ; rien n'est modifié sans votre accord.";

/**
 * Welcome suggestions (UX §4.3.2), in display order. Clicking one sends its
 * text as the user message.
 */
export const ASSISTANT_SUGGESTIONS = [
  "Comparer mon CV à l'offre",
  "Proposer une accroche adaptée",
  "Améliorer une expérience",
] as const;

/** Context line under the panel header (UX §4.3.1). */
export function assistantContextLine(offer: ActiveOffer | null): string {
  if (offer === null) {
    return "Lit votre CV. Aucune offre active.";
  }
  const jobTitle = offer.keyPoints.jobTitle?.trim();
  if (jobTitle === undefined || jobTitle === "") {
    return "Lit votre CV et l'offre.";
  }
  return `Lit votre CV et l'offre : ${jobTitle}`;
}

/**
 * Every default label of `CopilotChat` in French (NFR11). The component falls
 * back to English for any label left out, so the whole set is provided.
 */
export const ASSISTANT_CHAT_LABELS = {
  chatInputPlaceholder: "Demandez une comparaison ou une reformulation…",
  chatInputToolbarStartTranscribeButtonLabel: "Dicter",
  chatInputToolbarCancelTranscribeButtonLabel: "Annuler la dictée",
  chatInputToolbarFinishTranscribeButtonLabel: "Terminer la dictée",
  chatInputToolbarAddButtonLabel: "Ajouter un fichier",
  chatInputToolbarToolsButtonLabel: "Outils",
  chatInputToolbarSendButtonLabel: "Envoyer",
  chatInputToolbarStopButtonLabel: "Arrêter",
  assistantMessageToolbarCopyCodeLabel: "Copier le code",
  assistantMessageToolbarCopyCodeCopiedLabel: "Code copié",
  assistantMessageToolbarCopyMessageLabel: "Copier le message",
  assistantMessageToolbarInspectorLabel: "Inspecteur",
  assistantMessageToolbarInspectorDescription: "Ouvrir dans l'inspecteur",
  assistantMessageToolbarInspectorLocalOnlyLabel: "Inspecteur local",
  assistantMessageToolbarInspectorLocalOnlyDescription: "Disponible en local uniquement",
  assistantMessageToolbarInspectorTitle: "Inspecteur",
  assistantMessageToolbarInspectorHideLabel: "Masquer l'inspecteur",
  assistantMessageToolbarInspectorHideDescription: "Masquer l'inspecteur",
  assistantMessageToolbarThumbsUpLabel: "Réponse utile",
  assistantMessageToolbarThumbsDownLabel: "Réponse inutile",
  assistantMessageFeedbackCommentPlaceholder: "Votre commentaire",
  assistantMessageFeedbackCommentSubmitLabel: "Envoyer",
  assistantMessageToolbarReadAloudLabel: "Lire à voix haute",
  assistantMessageToolbarRegenerateLabel: "Régénérer",
  userMessageToolbarCopyMessageLabel: "Copier le message",
  userMessageToolbarEditMessageLabel: "Modifier le message",
  userMessageToolbarPreviousBranchLabel: "Version précédente",
  userMessageToolbarNextBranchLabel: "Version suivante",
  chatDisclaimerText:
    "L'assistant peut se tromper. Vérifiez chaque proposition avant de l'accepter.",
  chatToggleOpenLabel: "Afficher l'assistant",
  chatToggleCloseLabel: "Masquer l'assistant",
  chatScrollToBottomLabel: "Nouveaux messages",
  chatConnectingLabel: "Connexion à l'assistant…",
  modalHeaderTitle: "Assistant",
  welcomeMessageText: ASSISTANT_WELCOME_MESSAGE,
  reasoningMessageThinkingLabel: "L'assistant réfléchit…",
  chatInputSlashMenuLabel: "Commandes",
  chatInputSlashMenuEmptyText: "Aucune commande",
  attachmentRemoveButtonLabel: "Retirer le fichier",
  attachmentPlayVideoButtonLabel: "Lire la vidéo",
  attachmentPreviewCloseButtonLabel: "Fermer l'aperçu",
  modalHeaderCloseButtonLabel: "Fermer",
  modalHeaderThreadsButtonLabel: "Conversations",
  sidebarLabel: "Assistant",
} satisfies CopilotChatLabels;

/** Title of the panel (UX §4.3.1). */
export const ASSISTANT_TITLE = "Assistant";

/** Retry button label (UX §4.3.2, §6.2). */
export const RETRY_LABEL = "Réessayer";
