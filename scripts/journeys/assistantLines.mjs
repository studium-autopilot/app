/** Journey definitions (what a linked assistant changed, and Rückgängig) for scripts/journeys.mjs. */
import { aria, expect, IPHONE, monday, nav, tap } from "../journeys-args.mjs";

const LINK_CLAUDE = [
  "--route",
  "/einstellungen/ki",
  ...tap("Assistenten verbinden"),
  "--tap-exact",
  "Claude",
  ...tap("Zustimmen und verbinden"),
];

export const assistantLineJourneys = [
  {
    // The plan states' claude.ai was connected before this code, so the guide stays on its steps and the sheet closes with
    // "Abbrechen" ("Fertig" only once an assistant connects with the code); the device is linked either way.
    id: "lernplan-assistant",
    area: "lernplan",
    covers: ["lp-assistant-line"],
    args: [
      ...monday("10:00"),
      ...IPHONE,
      "--connector",
      "plan",
      ...LINK_CLAUDE,
      ...expect("Füge Studium Autopilot hinzu"),
      ...tap("Abbrechen"),
      ...nav("Lernen"),
      ...expect("Von deinem Assistenten (claude.ai): 3 Kapitel abgehakt"),
      ...aria('button "Rückgängig"'),
    ],
  },
  {
    // A deck the assistant sent goes with one tap, but not once the student rated a card of it: then Rückgängig asks, Abbrechen
    // keeps it, and only "Stapel löschen" takes it.
    id: "karten-undo-asks",
    area: "lernplan",
    covers: ["karten-arrival-line"],
    args: [
      ...monday("10:00"),
      ...IPHONE,
      "--connector",
      "deck",
      ...LINK_CLAUDE,
      ...expect("Füge Studium Autopilot hinzu"),
      ...tap("Abbrechen"),
      ...nav("Lernen"),
      "--tap-exact",
      "Karteikarten",
      ...expect("neuer Stapel „Optimierung unter Nebenbedingungen“ · 8 Karten"),
      "--tap-exact",
      "Optimierung unter Nebenbedingungen",
      "--role",
      "button",
      "--tap-exact",
      "Lernen",
      ...tap("Antwort zeigen", "Einfach, wieder"),
      ...tap("Schließen", "Zurück"),
      ...tap("Rückgängig"),
      ...aria('alertdialog "„Optimierung unter Nebenbedingungen“ löschen?"'),
      ...expect("Du hast schon damit gelernt. Das Löschen lässt sich nicht rückgängig machen."),
      ...tap("Abbrechen"),
      ...expect("neuer Stapel „Optimierung unter Nebenbedingungen“ · 8 Karten"),
      ...tap("Rückgängig", "Stapel löschen"),
      "--expect-not",
      "Optimierung unter Nebenbedingungen",
    ],
  },
];
