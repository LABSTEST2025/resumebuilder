import { describe, expect, it } from "vitest";

import expectations from "../../../contracts/fixtures/expectations.json";
import offerDemo from "../../../contracts/fixtures/offer-demo.json";
import { ActiveOffer } from "../../domain/offer/schema";
import {
  ASSISTANT_CHAT_LABELS,
  ASSISTANT_SUGGESTIONS,
  ASSISTANT_WELCOME_MESSAGE,
  assistantContextLine,
} from "./texts";

function demoOffer(): ActiveOffer {
  return ActiveOffer.parse({
    id: "offer-1",
    source: { kind: "text" },
    analyzedAt: "2026-11-14T10:00:00Z",
    content: offerDemo.text,
    truncated: false,
    cvWasEmpty: false,
    keyPoints: expectations.offerDemo,
  });
}

describe("assistant texts", () => {
  it("reuses the exact UX welcome message and suggestions", () => {
    expect(ASSISTANT_WELCOME_MESSAGE).toBe(
      "Je lis votre CV et l'offre active. Je peux comparer les deux et proposer des reformulations ; rien n'est modifié sans votre accord.",
    );
    expect(ASSISTANT_SUGGESTIONS).toEqual([
      "Comparer mon CV à l'offre",
      "Proposer une accroche adaptée",
      "Améliorer une expérience",
    ]);
    expect(ASSISTANT_CHAT_LABELS.welcomeMessageText).toBe(ASSISTANT_WELCOME_MESSAGE);
    expect(ASSISTANT_CHAT_LABELS.chatInputToolbarSendButtonLabel).toBe("Envoyer");
    expect(ASSISTANT_CHAT_LABELS.chatInputPlaceholder).toBe(
      "Demandez une comparaison ou une reformulation…",
    );
  });

  it("describes the active state of the shared context", () => {
    expect(assistantContextLine(null)).toBe("Lit votre CV. Aucune offre active.");
    expect(assistantContextLine(demoOffer())).toBe(
      "Lit votre CV et l'offre : Développeur·se full-stack React / Python",
    );
  });

  it("keeps the context readable when the offer has no job title", () => {
    const offer = demoOffer();
    const keyPoints = offer.keyPoints;
    expect(
      assistantContextLine({
        ...offer,
        keyPoints: { ...keyPoints, jobTitle: null },
      }),
    ).toBe("Lit votre CV et l'offre.");
  });
});
