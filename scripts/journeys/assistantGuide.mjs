/** Journey definitions (the setup guide "KI-Assistent verbinden") for scripts/journeys.mjs. */
import { aria, expect, IPHONE, MENU, monday, tap } from "../journeys-args.mjs";

const button = (label) => ["--role", "button", "--tap-exact", label];
const not = (text) => ["--expect-not", text];
/** The guide up to the assistant's first step; `plan`'s claude.ai was connected before, so the guide stays on its steps. */
const guide = (assistant) => [
  "--route",
  "/einstellungen/ki",
  ...tap("Assistenten verbinden"),
  "--tap-exact",
  assistant,
  ...tap("Zustimmen und verbinden"),
];
const STAYS = ["--connector", "plan"];
const journey = (id, args) => ({
  id,
  area: "einstellungen",
  covers: ["einst-ki-sheet"],
  args: [...monday("10:00"), ...IPHONE, ...args],
});

export const assistantGuideJourneys = [
  // Claude's link opens its dialog filled in and copies the address; left at the next step, the guide goes on there.
  journey("ki-guide-claude", [
    ...STAYS,
    // No number before the choice, as each assistant's guide has its own length; the same total on every page after it.
    "--route",
    "/einstellungen/ki",
    ...tap("Assistenten verbinden"),
    "--expect-aria-not",
    "progressbar",
    "--tap-exact",
    "Claude",
    ...expect("2 von 5"),
    ...button("Zurück"),
    "--expect-aria-not",
    "progressbar",
    "--tap-exact",
    "Claude",
    ...expect("2 von 5"),
    ...tap("Zustimmen und verbinden"),
    ...expect("Auf diesem iPhone, in Claude", "3 von 5"),
    ...button("In Claude öffnen"),
    ...expect(
      "opened: https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Studium%20Autopilot&connectorUrl=https%3A%2F%2Fmcp.studium-autopilot.de%2Fmcp",
      "copied: https://mcp.studium-autopilot.de/mcp",
      "Adresse kopiert.",
    ),
    ...button("Weiter"),
    ...expect("Melde dich an", "4 von 5"),
    ...tap("Abbrechen"),
    ...tap("Claude weiter verbinden"),
    ...expect("Melde dich an", "Danach öffnet sich eine Seite von Studium Autopilot."),
    ...button("Weiter"),
    ...aria('button "Kopieren"'),
    ...expect("nur einmal gültig"),
  ]),
  // The way without the link: from its help to the same sign-in, and back to the link.
  journey("ki-guide-by-hand", [
    ...STAYS,
    ...guide("Claude"),
    ...tap("Klappt der Link nicht?"),
    ...button("Von Hand hinzufügen"),
    ...expect("Öffne die Connectoren"),
    ...button("Connectoren öffnen"),
    ...expect("opened: https://claude.ai/customize/connectors"),
    ...button("Weiter"),
    ...expect("Trage die Adresse ein"),
    ...button("Weiter"),
    ...expect("Melde dich an"),
    ...button("Zurück"),
    ...button("Zurück"),
    ...button("Zurück"),
    ...aria('button "In Claude öffnen"'),
  ]),
  // ChatGPT needs a computer: said at the choice, with a way over that carries no code.
  journey("ki-guide-chatgpt", [
    ...STAYS,
    "--route",
    "/ki-assistent",
    ...expect("GEHT AUF DIESEM IPHONE", "BRAUCHT EINEN COMPUTER", "Laut OpenAI nur mit Business, Enterprise oder Edu"),
    "--tap-exact",
    "ChatGPT",
    ...tap("Zustimmen und verbinden"),
    ...expect("Am Computer, auf chatgpt.com"),
    ...button("An meinen Computer schicken"),
    ...expect("shared: Studium Autopilot mit ChatGPT verbinden: Öffne am Computer", "https://chatgpt.com/plugins"),
    ...tap("Der Menüpunkt fehlt?"),
    ...expect("Mit Claude geht es auch kostenlos."),
    ...tap("Der Menüpunkt fehlt?"),
    ...not("Mit Claude geht es auch kostenlos."),
  ]),
  // The connection came while the guide was closed: opened again it says so instead of asking for the next step.
  journey("ki-guide-came-meanwhile", [
    ...guide("Claude"),
    ...tap("Abbrechen"),
    "--wait",
    "4500",
    ...tap("Claude weiter verbinden"),
    ...aria('alertdialog "Neue Verbindung: claude.ai"'),
    "--tap-exact",
    "Ja",
    ...expect("Was soll ich heute lernen?"),
    ...not("In Claude öffnen"),
    ...tap("Fertig"),
    ...expect("Weiteren Assistenten verbinden"),
  ]),
  // That connection wasn't the student's: ended, the guide is back at its step instead of an empty page.
  journey("ki-guide-came-refused", [
    ...guide("Claude"),
    ...tap("Abbrechen"),
    "--wait",
    "4500",
    ...tap("Claude weiter verbinden"),
    ...tap("Nein, trennen"),
    ...expect("Füge Studium Autopilot hinzu"),
    ...aria('button "In Claude öffnen"'),
  ]),
  // The code ran out while the student was in the assistant: the page says so and gives a new one.
  journey("ki-guide-code-expired", [
    ...STAYS,
    ...guide("Claude"),
    ...button("Weiter"),
    ...button("Weiter"),
    ...expect("Gültig bis"),
    "--clock",
    "660000",
    "--wait",
    "1000",
    ...expect("Abgelaufen"),
    ...tap("Der Code ist abgelaufen?"),
    ...expect("Dann steht oben „Neuer Code“."),
    ...button("Neuer Code"),
    ...expect("nur einmal gültig"),
    ...not("Abgelaufen"),
  ]),
  // Left halfway, the guide goes on from Heute's card at the step it was left at, and closing it leads back to Heute.
  journey("ki-guide-from-heute", [
    ...STAYS,
    "--assistant-reminder",
    ...guide("Claude"),
    ...button("Weiter"),
    ...expect("Melde dich an"),
    ...tap("Abbrechen"),
    ...MENU,
    ...button("Heute"),
    ...tap("Weiter verbinden"),
    ...expect("Melde dich an"),
    ...tap("Abbrechen"),
    ...aria('heading "Guten Morgen', 'button "Weiter verbinden"'),
  ]),
];
