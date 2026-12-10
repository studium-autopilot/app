import type { SuggestionChannel, SuggestionKind, SuggestionResult } from "@studium-autopilot/core";

/**
 * Whether the app offers "Fehlt etwas?" (Über, "Quelle fehlt?", "Studiengang fehlt?"): not in the Windows app, which sends no
 * request but to the university, its mail servers and the central data (docs/desktop.md, and the privacy policy says it has no
 * "Fehlt etwas?"), so its form could only answer "keine Verbindung".
 */
export const offersSuggestions = (desktopScreens: boolean): boolean => !desktopScreens;

/** "Fehlt etwas?": the three kinds of request (Philip's decision on 15). */
export const SUGGESTION_KINDS: readonly { key: SuggestionKind; label: string }[] = [
  { key: "source", label: "Quelle" },
  { key: "feature", label: "Funktion" },
  { key: "programme", label: "Studiengang" },
];

export const SUGGESTION_CHANNELS: readonly { key: SuggestionChannel; label: string }[] = [
  { key: "instagram", label: "Instagram" },
  { key: "web", label: "Website" },
  { key: "newsletter", label: "Newsletter" },
  { key: "other", label: "Andere" },
];

export function isSuggestionKind(value: string | undefined): value is SuggestionKind {
  return SUGGESTION_KINDS.some((kind) => kind.key === value);
}

/** What the sheet says after "Senden"; null for `sent`, which closes the sheet and thanks in a toast. */
export function suggestionResultText(result: SuggestionResult): string | null {
  switch (result.kind) {
    case "sent":
      return null;
    case "tooMany":
      return "Du hast gerade viele Wünsche geschickt. Versuch es später noch einmal.";
    case "offline":
      return "Nicht gesendet: keine Verbindung.";
    case "failed":
      return "Nicht gesendet. Versuch es später noch einmal.";
    case "invalid":
      return result.problem === "missing" ? "Ein Pflichtfeld ist noch leer." : "Ein Feld ist zu lang.";
  }
}

/** Under a field over the receiver's limit, which would refuse the request: "Höchstens 500 Zeichen, jetzt 512." */
export function lengthProblem(text: string, limit: number): string | null {
  return text.length > limit ? `Höchstens ${limit} Zeichen, jetzt ${text.length}.` : null;
}
