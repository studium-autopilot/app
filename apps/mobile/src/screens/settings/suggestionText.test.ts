import { describe, expect, it } from "vitest";
import { isSuggestionKind, lengthProblem, offersSuggestions, suggestionResultText } from "./suggestionText";

describe("Fehlt etwas?", () => {
  it("says what happened to a request, and nothing after it arrived", () => {
    expect(suggestionResultText({ kind: "sent" })).toBeNull();
    expect(suggestionResultText({ kind: "offline" })).toBe("Nicht gesendet: keine Verbindung.");
    expect(suggestionResultText({ kind: "tooMany" })).toBe("Du hast gerade viele Wünsche geschickt. Versuch es später noch einmal.");
    expect(suggestionResultText({ kind: "failed", status: 503 })).toBe("Nicht gesendet. Versuch es später noch einmal.");
    expect(suggestionResultText({ kind: "invalid", field: "text", problem: "tooLong" })).toBe("Ein Feld ist zu lang.");
  });

  it("speaks up only past the receiver's limit", () => {
    expect(lengthProblem("x".repeat(500), 500)).toBeNull();
    expect(lengthProblem("x".repeat(512), 500)).toBe("Höchstens 500 Zeichen, jetzt 512.");
  });

  it("knows its kinds", () => {
    expect(isSuggestionKind("source")).toBe(true);
    expect(isSuggestionKind("quelle")).toBe(false);
    expect(isSuggestionKind(undefined)).toBe(false);
  });
});

describe("where \"Fehlt etwas?\" is offered (F7)", () => {
  it("on the iPhone and iPad, never in the Windows app, which sends it nowhere", () => {
    expect(offersSuggestions(false)).toBe(true);
    expect(offersSuggestions(true)).toBe(false);
  });
});
