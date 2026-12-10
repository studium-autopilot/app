/**
 * The setup guide of "KI-Assistent verbinden" (`AssistantSheet.tsx`): for each assistant the student can pick, the things to do
 * in it, one per page, each said in full sentences for someone who never added a connector: what to open, where to click, what
 * goes in which field (Philip, 10.12.: "Do not focus on what's happening but on what the user has to do"). Where a step acts on
 * the assistant's dialog, the page draws that dialog with the step's places marked (`GuideShot.tsx`). The labels are the
 * vendors' own German ones, from their help pages as of 30.11.2026 (`help`): Claude's "Anpassen › Connectoren", ChatGPT's
 * "Plugins". Those menus move; every step links the vendor's own guide for when they did.
 * Claude Code and Codex are added in the terminal: their steps are the two commands, checked against `claude mcp --help` 2.1.331
 * and `codex mcp --help` 0.174.0 on 08.12.2026. Both sign in with their own OAuth login.
 */

/** The assistants the guide knows; `other` is any MCP client with OAuth (an IDE, …). */
export type AssistantChoice = "claude" | "chatgpt" | "claudeCode" | "codex" | "other";

export const ASSISTANT_CHOICES: readonly AssistantChoice[] = ["claude", "chatgpt", "claudeCode", "codex", "other"];

/** A field of the drawn dialog: its label and what goes in it; `step` is the step (from 1) whose page marks it. */
export interface ShotField {
  label: string;
  /** `url` stands for the connector's address, filled in where the picture is drawn. */
  value: string | { kind: "url" };
  step?: number;
}

/** A picture of one dialog: the address bar's host, the dialog's title, its fields and its one button. */
export interface Shot {
  host: string;
  title: string;
  fields: readonly ShotField[];
  /** A box ticked in the dialog, above the button (ChatGPT's risk notice). */
  check?: { label: string; step?: number };
  button: { label: string; step?: number };
}

/** A value the student copies on a step's page: the connector's name or its address. */
export interface CopyValue {
  label: string;
  value: string | { kind: "url" };
}

/** One page of the guide: one thing to do, said as an instruction, then in sentences how. */
export interface GuideStep {
  title: string;
  text: string;
  /** Values to copy into the assistant, each with its own Kopieren. */
  copy?: readonly CopyValue[];
  /** A command for the terminal, drawn in a terminal window with its own Kopieren. */
  command?: (url: string) => string;
  /** A place to open from the phone, for a student who does it there. */
  open?: { label: string; url: string };
  /** A second way, for a case only some students have (a computer without a browser). */
  aside?: { label: string; text: string };
}

export interface AssistantGuide {
  name: string;
  /** Where it runs, under its name in the choice. */
  where: string;
  steps: readonly GuideStep[];
  /** The assistant's dialog, drawn on the pages of the steps it names. */
  shot: Shot | null;
  /** How the student switches the connector on in a chat, once it is connected. */
  inChat: string;
  /** The vendor's own guide, for when its menus moved. */
  help: { label: string; url: string } | null;
}

/** The name the connector gets in the assistant; the sign-in page names the app the same way. */
export const CONNECTOR_NAME = "Studium Autopilot";

/** Its name in a terminal program's list of MCP servers, where a name has no spaces. */
export const SERVER_NAME = "studium-autopilot";

const NAME_AND_URL: readonly CopyValue[] = [
  { label: "Name", value: CONNECTOR_NAME },
  { label: "Adresse", value: { kind: "url" } },
];

/** A computer without a browser (over SSH): the login prints its address, and takes back the one the browser ends on. */
const NO_BROWSER =
  "Häng an den Befehl „-⁠-⁠no-⁠browser“ an. Öffne die Adresse, die das Terminal dann zeigt, hier auf dem Handy, und kopiere " +
  "am Ende die Adresse aus der Adresszeile zurück ins Terminal.";

/** The terminal programs' steps: open the terminal, add the connector, sign in. `name` is the program, `add` and `login` its two commands. */
function terminalSteps(name: string, add: (url: string) => string, login: string): readonly GuideStep[] {
  return [
    {
      title: "Öffne das Terminal",
      text:
        `Am Mac: Drück cmd und Leertaste, tippe „Terminal“ und drück die Eingabetaste. Unter Windows: Öffne das Startmenü, tippe ` +
        `„Terminal“ und öffne es. ${name} muss dort schon installiert sein.`,
    },
    {
      title: "Füge Studium Autopilot hinzu",
      text: "Kopiere diesen Befehl, füge ihn im Terminal ein und drück die Eingabetaste. Das Terminal bestätigt es mit einer Zeile.",
      command: add,
    },
    {
      title: "Melde dich an",
      text:
        "Kopiere auch diesen Befehl, füge ihn im Terminal ein und drück die Eingabetaste. Dein Browser öffnet dann eine Seite von " +
        "Studium Autopilot. Lass sie offen und tippe hier auf „Weiter“.",
      command: () => login,
      aside: { label: "Ohne Browser", text: NO_BROWSER },
    },
  ];
}

export const GUIDES: Readonly<Record<AssistantChoice, AssistantGuide>> = {
  claude: {
    name: "Claude",
    where: "claude.ai oder die Claude-App am Rechner",
    steps: [
      {
        title: "Öffne Claude",
        text: "Öffne claude.ai im Browser oder die Claude-App auf deinem Computer und melde dich an. Am Handy geht es auch: Öffne claude.ai im Browser.",
        open: { label: "claude.ai öffnen", url: "https://claude.ai" },
      },
      {
        title: "Öffne die Connectoren",
        text: "Klicke in Claude auf „Anpassen“ und dann auf „Connectoren“.",
      },
      {
        title: "Lege einen Connector an",
        text: "Klicke auf „+ Hinzufügen“ und dann auf „Benutzerdefinierten Connector hinzufügen“. Es öffnet sich ein Fenster mit zwei Feldern.",
      },
      {
        title: "Trag Name und Adresse ein",
        text:
          "Schreib „Studium Autopilot“ ins Feld „Name“. Ins Feld „URL des Remote-MCP-Servers“ kommt die Adresse unten. Am Handy kopierst du " +
          "sie, am Computer tippst du sie ab.",
        copy: NAME_AND_URL,
      },
      {
        title: "Füge ihn hinzu und melde dich an",
        text:
          "Klicke zweimal auf „Weiter“ und dann auf „Hinzufügen“. Klicke danach bei „Authentifizierung“ auf „Jetzt anmelden“. Es öffnet " +
          "sich eine Seite von Studium Autopilot. Lass sie offen und tippe hier auf „Weiter“.",
      },
    ],
    shot: {
      host: "claude.ai",
      title: "Benutzerdefinierten Connector hinzufügen",
      fields: [
        { label: "Name", value: CONNECTOR_NAME, step: 4 },
        { label: "URL des Remote-MCP-Servers", value: { kind: "url" }, step: 4 },
      ],
      button: { label: "Hinzufügen", step: 5 },
    },
    inChat: "Unten links auf „+“, dann „Connectoren“ und Studium Autopilot einschalten.",
    help: { label: "Anleitung von Anthropic", url: "https://support.claude.com/de/articles/11175166" },
  },
  chatgpt: {
    name: "ChatGPT",
    where: "chatgpt.com im Browser, mit Pro, Business oder Edu",
    steps: [
      {
        title: "Öffne ChatGPT",
        text: "Öffne chatgpt.com im Browser und melde dich an. Das geht nur mit einem Abo Pro, Business oder Edu.",
        open: { label: "chatgpt.com öffnen", url: "https://chatgpt.com" },
      },
      {
        title: "Öffne die Plugins",
        text: "Klicke in ChatGPT auf „Plugins“ und dort auf „+“.",
      },
      {
        title: "Lege einen Server an",
        text: "Klicke auf „Benutzerdefinierten MCP-Server hinzufügen“. Es öffnet sich ein Fenster mit mehreren Feldern.",
      },
      {
        title: "Trag Name und Adresse ein",
        text:
          "Schreib „Studium Autopilot“ ins Feld „Name“. Ins Feld „Verbindung“ kommt die Adresse unten. Wähle bei „Authentifizierung“ " +
          "„OAuth“. Am Handy kopierst du die Adresse, am Computer tippst du sie ab.",
        copy: NAME_AND_URL,
      },
      {
        title: "Erstelle das Plugin",
        text:
          "Setz den Haken bei „Ich verstehe und möchte fortfahren“ und klicke auf „Als Plugin erstellen“. Sobald sich eine Seite von " +
          "Studium Autopilot öffnet, tippe hier auf „Weiter“.",
      },
    ],
    shot: {
      host: "chatgpt.com",
      title: "Benutzerdefinierten MCP-Server hinzufügen",
      fields: [
        { label: "Name", value: CONNECTOR_NAME, step: 4 },
        { label: "Verbindung", value: { kind: "url" }, step: 4 },
        { label: "Authentifizierung", value: "OAuth", step: 4 },
      ],
      check: { label: "Ich verstehe und möchte fortfahren", step: 5 },
      button: { label: "Als Plugin erstellen", step: 5 },
    },
    inChat: "„@“ tippen und Studium Autopilot wählen.",
    help: { label: "Anleitung von OpenAI", url: "https://help.openai.com/de-de/articles/12584461" },
  },
  claudeCode: {
    name: "Claude Code",
    where: "Im Terminal auf deinem Rechner",
    steps: terminalSteps("Claude Code", (url) => `claude mcp add --transport http --scope user ${SERVER_NAME} ${url}`, `claude mcp login ${SERVER_NAME}`),
    shot: null,
    inChat: "Einfach fragen: Claude Code nimmt Studium Autopilot von selbst dazu. „/mcp“ zeigt, ob er verbunden ist.",
    help: { label: "Anleitung von Anthropic", url: "https://code.claude.com/docs/de/mcp" },
  },
  codex: {
    name: "Codex",
    where: "Im Terminal auf deinem Rechner",
    steps: terminalSteps("Codex", (url) => `codex mcp add ${SERVER_NAME} --url ${url}`, `codex mcp login ${SERVER_NAME}`),
    shot: null,
    inChat: "Einfach fragen: Codex nimmt Studium Autopilot von selbst dazu. „/mcp“ zeigt, ob er verbunden ist.",
    help: { label: "Anleitung von OpenAI", url: "https://learn.chatgpt.com/docs/extend/mcp?surface=cli" },
  },
  other: {
    name: "Anderer Assistent",
    where: "Jedes Programm, das MCP-Server mit Anmeldung verbindet",
    steps: [
      {
        title: "Füge einen MCP-Server hinzu",
        text:
          "Öffne in deinem Programm die Einstellungen für MCP-Server und füge einen neuen hinzu: einen Server im Internet (über HTTP), " +
          "kein Programm auf deinem Rechner. Als Adresse kommt die unten hinein.",
        copy: NAME_AND_URL,
      },
      {
        title: "Wähle die Anmeldung über OAuth",
        text: "Stell die Anmeldung auf „OAuth“. Eine eigene Client-ID oder ein Passwort brauchst du nicht.",
      },
      {
        title: "Speichere und melde dich an",
        text: "Speichere den Server und starte die Anmeldung. Sobald sich eine Seite von Studium Autopilot öffnet, tippe hier auf „Weiter“.",
      },
    ],
    shot: {
      host: "Einstellungen",
      title: "MCP-Server hinzufügen",
      fields: [
        { label: "Name", value: CONNECTOR_NAME, step: 1 },
        { label: "URL", value: { kind: "url" }, step: 1 },
        { label: "Anmeldung", value: "OAuth", step: 2 },
      ],
      button: { label: "Hinzufügen", step: 3 },
    },
    inChat: "Je nach Programm ist er gleich da oder wird dort eingeschaltet.",
    help: null,
  },
};

/** Whether a step's page draws the dialog: when the dialog marks a place of that step (`n` from 1). */
export function shotFor(guide: AssistantGuide, n: number): Shot | null {
  const { shot } = guide;
  if (!shot) return null;
  const steps = [...shot.fields.map((field) => field.step), shot.check?.step, shot.button.step];
  return steps.includes(n) ? shot : null;
}

/** What the student can ask first, once connected: each answered from what the snapshot holds (docs/connector.md › Tools). */
export const FIRST_QUESTIONS: readonly string[] = ["Was steht diese Woche an?", "Welche Fristen laufen bald ab?", "Was soll ich heute lernen?"];
