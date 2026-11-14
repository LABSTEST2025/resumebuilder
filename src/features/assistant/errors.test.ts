import { describe, expect, it } from "vitest";

import { assistantErrorMessage, mapRunErrorMessage } from "./errors";

describe("assistant run error mapping", () => {
  it("keeps the missing-model cause", () => {
    expect(mapRunErrorMessage("model_not_configured")).toBe("model_not_configured");
    expect(assistantErrorMessage("model_not_configured")).toEqual({
      title: "Modèle non configuré",
      nextStep: "Définissez OPENROUTER_API_KEY dans le fichier .env, puis relancez l'application.",
    });
  });

  it("keeps the unreachable-model cause", () => {
    expect(mapRunErrorMessage("model_unreachable")).toBe("model_unreachable");
  });

  it("maps an unknown message or a runtime failure to the unreachable assistant", () => {
    for (const message of [undefined, null, "", "boom", "agent_unreachable"]) {
      expect(mapRunErrorMessage(message)).toBe("agent_unreachable");
    }
    expect(assistantErrorMessage("agent_unreachable")).toEqual({
      title: "Assistant injoignable",
      nextStep: "Vérifiez que l'application a été lancée avec npm run dev, puis réessayez.",
    });
    expect(assistantErrorMessage("model_unreachable")).toEqual(
      assistantErrorMessage("agent_unreachable"),
    );
  });

  it("ignores surrounding whitespace in the run error message", () => {
    expect(mapRunErrorMessage("  model_not_configured\n")).toBe("model_not_configured");
  });
});
