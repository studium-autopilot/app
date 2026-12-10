/**
 * The setup guide of "KI-Assistent verbinden" (`AssistantSheet.tsx`): for each assistant the student can pick, where in it the
 * connector goes, as a drawn picture of that place (`GuideShot.tsx`) and two or three short steps under it, then where in a chat
 * it is switched on. The labels are the vendors' own German ones, from their help pages as of 30.11.2026 (`help`): Claude's
 * "Anpassen › Connectoren", ChatGPT's "Plugins". Those menus move; the help link under the steps is the way on when they did.
 * Claude Code and Codex are added in the terminal: their guide is the two commands, checked against `claude mcp --help` 2.1.331 and
 * `codex mcp --help` 0.174.0 on 08.12.2026. Both sign in with their own OAuth login; the student types the code on our page.
 */

/** The assistants the guide knows; `other` is any MCP client with OAuth (an IDE, …). */
export type AssistantChoice = "claude" | "chatgpt" | "claudeCode" | "codex" | "other";

export const ASSISTANT_CHOICES: readonly AssistantChoice[] = ["claude", "chatgpt", "claudeCode", "codex", "other"];

/** A field of the drawn dialog: its label and what goes in it; `mark` numbers the step that fills it. */
export interface ShotField {
  label: string;
  /** `url` and `code` stand for the connector's address and the pairing code, filled in where the picture is drawn. */
  value: string | { kind: "url" } | { kind: "code" };
  mark?: number;
}

/** A picture of one dialog: the address bar's host, the dialog's title, its fields and its one button. */
export interface Shot {
  host: string;
  title: string;
  fields: readonly ShotField[];
  /** A box ticked in the dialog, above the button (ChatGPT's risk notice). */
  check?: { label: string; mark?: number };
  button: { label: string; mark?: number };
}

export interface GuideStep {
  title: string;
  detail: string | null;
}

/**
 * Where the connector is added: a dialog, drawn with the steps that lead there and fill it; or the terminal, where each command
 * is a step of its own, in order.
 */
export type GuideAdd =
  | { kind: "dialog"; shot: Shot; steps: readonly GuideStep[] }
  | { kind: "terminal"; commands: (url: string) => readonly string[]; steps: readonly GuideStep[] };

export interface AssistantGuide {
  name: string;
  /** Where it runs, under its name in the choice. */
  where: string;
  add: GuideAdd;
  /** How the student switches the connector on in a chat, once it is connected. */
  inChat: string;
  /** The vendor's own guide, for when its menus moved. */
  help: { label: string; url: string } | null;
}

/** The name the connector gets in the assistant; the sign-in page names the app the same way. */
export const CONNECTOR_NAME = "Studium Autopilot";

/** Its name in a terminal program's list of MCP servers, where a name has no spaces. */
export const SERVER_NAME = "studium-autopilot";

/** What a terminal program's login does, and what to do on a computer without a browser (over SSH). */
const TERMINAL_STEPS: readonly GuideStep[] = [
  { title: "Den ersten Befehl ausführen", detail: "Im Terminal auf deinem Rechner" },
  { title: "Mit dem zweiten anmelden", detail: "Er öffnet unsere Seite im Browser; dort tippst du gleich den Code ein" },
];

export const GUIDES: Readonly<Record<AssistantChoice, AssistantGuide>> = {
  claude: {
    name: "Claude",
    where: "claude.ai oder die Claude-App am Rechner",
    add: {
      kind: "dialog",
      shot: {
        host: "claude.ai",
        title: "Benutzerdefinierten Connector hinzufügen",
        fields: [
          { label: "Name", value: CONNECTOR_NAME, mark: 2 },
          { label: "URL des Remote-MCP-Servers", value: { kind: "url" }, mark: 2 },
        ],
        button: { label: "Hinzufügen", mark: 3 },
      },
      steps: [
        { title: "Anpassen › Connectoren", detail: "Dort „+ Hinzufügen“ und „Benutzerdefinierten Connector hinzufügen“" },
        { title: "Name und URL eintragen", detail: "Die URL steht unten zum Kopieren" },
        { title: "Zweimal „Weiter“, dann „Hinzufügen“", detail: "Authentifizierung: „Jetzt anmelden“" },
      ],
    },
    inChat: "Unten links auf „+“, dann „Connectoren“ und Studium Autopilot einschalten.",
    help: { label: "Anleitung von Anthropic", url: "https://support.claude.com/de/articles/11175166" },
  },
  chatgpt: {
    name: "ChatGPT",
    where: "chatgpt.com im Browser, mit Pro, Business oder Edu",
    add: {
      kind: "dialog",
      shot: {
        host: "chatgpt.com",
        title: "Benutzerdefinierten MCP-Server hinzufügen",
        fields: [
          { label: "Name", value: CONNECTOR_NAME, mark: 2 },
          { label: "Verbindung", value: { kind: "url" }, mark: 2 },
          { label: "Authentifizierung", value: "OAuth" },
        ],
        check: { label: "Ich verstehe und möchte fortfahren", mark: 3 },
        button: { label: "Als Plugin erstellen", mark: 3 },
      },
      steps: [
        { title: "Plugins › +", detail: "Dort „Benutzerdefinierten MCP-Server hinzufügen“" },
        { title: "Name und URL eintragen", detail: "Die URL unter „Verbindung“, Authentifizierung über OAuth" },
        { title: "Haken setzen, „Als Plugin erstellen“", detail: null },
      ],
    },
    inChat: "„@“ tippen und Studium Autopilot wählen.",
    help: { label: "Anleitung von OpenAI", url: "https://help.openai.com/de-de/articles/12584461" },
  },
  claudeCode: {
    name: "Claude Code",
    where: "Im Terminal auf deinem Rechner",
    add: {
      kind: "terminal",
      commands: (url) => [`claude mcp add --transport http --scope user ${SERVER_NAME} ${url}`, `claude mcp login ${SERVER_NAME}`],
      steps: TERMINAL_STEPS,
    },
    inChat: "Einfach fragen: Claude Code nimmt Studium Autopilot von selbst dazu. „/mcp“ zeigt, ob er verbunden ist.",
    help: { label: "Anleitung von Anthropic", url: "https://code.claude.com/docs/de/mcp" },
  },
  codex: {
    name: "Codex",
    where: "Im Terminal auf deinem Rechner",
    add: {
      kind: "terminal",
      commands: (url) => [`codex mcp add ${SERVER_NAME} --url ${url}`, `codex mcp login ${SERVER_NAME}`],
      steps: TERMINAL_STEPS,
    },
    inChat: "Einfach fragen: Codex nimmt Studium Autopilot von selbst dazu. „/mcp“ zeigt, ob er verbunden ist.",
    help: { label: "Anleitung von OpenAI", url: "https://learn.chatgpt.com/docs/extend/mcp?surface=cli" },
  },
  other: {
    name: "Anderer Assistent",
    where: "Jedes Programm, das MCP-Server mit Anmeldung verbindet",
    add: {
      kind: "dialog",
      shot: {
        host: "Einstellungen",
        title: "MCP-Server hinzufügen",
        fields: [
          { label: "Name", value: CONNECTOR_NAME },
          { label: "URL", value: { kind: "url" }, mark: 1 },
          { label: "Anmeldung", value: "OAuth", mark: 2 },
        ],
        button: { label: "Hinzufügen", mark: 3 },
      },
      steps: [
        { title: "Einen Remote-MCP-Server hinzufügen", detail: "Mit der URL unten, über HTTP, nicht als lokales Programm" },
        { title: "Anmeldung über OAuth", detail: "Ohne eigenen Client: das Programm meldet sich selbst an" },
        { title: "Hinzufügen und anmelden", detail: null },
      ],
    },
    inChat: "Je nach Programm ist er gleich da oder wird dort eingeschaltet.",
    help: null,
  },
};

/** The page the assistant opens for the code (`apps/connector/src/pages.ts`), drawn with the code the sheet shows filled in. */
export function codeShot(client: string): Shot {
  return {
    host: "mcp.studium-autopilot.de",
    title: `Verbinden mit ${client}`,
    fields: [{ label: "Code aus der App", value: { kind: "code" }, mark: 1 }],
    button: { label: "Verbinden", mark: 2 },
  };
}

/**
 * The client the sign-in page names for a choice, as the picture shows it: a host, a terminal program as the page names any
 * program with a loopback redirect, and another program's name is unknown before it comes.
 */
export function clientHost(choice: AssistantChoice): string {
  switch (choice) {
    case "claude":
      return "claude.ai";
    case "chatgpt":
      return "chatgpt.com";
    case "claudeCode":
    case "codex":
      return "ein Programm auf deinem Rechner";
    case "other":
      return "deinem Programm";
  }
}

/** What the student can ask first, once connected: each answered from what the snapshot holds (docs/connector.md › Tools). */
export const FIRST_QUESTIONS: readonly string[] = ["Was steht diese Woche an?", "Welche Fristen laufen bald ab?", "Was soll ich heute lernen?"];
