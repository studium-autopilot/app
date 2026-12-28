/** Web harness only: the deck the stand-in connector's assistants send (`webConnector.ts`, `webConnectorPlan.ts`). */
import type { DeckPayload } from "@studium-autopilot/connector/client";

/** Invented: a deck on a first-semester topic of the demo's S100, with a cloze, a reversed card, two chapters and a line kept with a remark. */
export const WEB_DECK: DeckPayload = {
  v: 1,
  title: "Optimierung unter Nebenbedingungen",
  module: "S100",
  chapters: ["Lagrange", "Kuhn-Tucker"],
  notes: [
    ["basic", "Lagrange-Funktion für max f(x, y) unter g(x, y) = c", "L = f(x, y) − λ · (g(x, y) − c)", 0],
    [
      "basic",
      "Was misst der Lagrange-Multiplikator λ?",
      "Wie stark der optimale Wert steigt, wenn die Nebenbedingung um eine Einheit gelockert wird.",
      0,
    ],
    ["reversed", "Stationärer Punkt", "Ein Punkt, an dem alle partiellen Ableitungen null sind", 0],
    ["cloze", "Im Optimum gilt {{c1::∇f = λ · ∇g}}.", "", 0],
    [
      "basic",
      "Bedingung zweiter Ordnung bei zwei Variablen",
      "Die geränderte Hesse-Matrix entscheidet über Maximum oder Minimum.",
      0,
    ],
    ["basic", "Komplementärer Schlupf", "λ · (g(x) − c) = 0: Entweder bindet die Nebenbedingung, oder λ ist null.", 1],
    ["cloze", "Bei g(x) ≤ c ist im Maximum {{c1::λ ≥ 0}}.", "", 1],
  ],
  lines: [[14, "mergedLine"]],
};
