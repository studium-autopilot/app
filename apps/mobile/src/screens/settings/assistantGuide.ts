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

import { CONNECTOR_NAME } from "./assistantShots";
export { shotFor } from "./assistantShots";

/** The assistants the guide knows; `other` is any MCP client with OAuth (an IDE, …). */
export type AssistantChoice =
  | "claude"
  | "chatgpt"
  | "gemini"
  | "claudeCode"
  | "codex"
  | "antigravity"
  | "geminiCli"
  | "other";

/** Standard everyday assistants shown first in the picker. */
export const STANDARD_CHOICES: readonly AssistantChoice[] = ["claude", "chatgpt", "gemini"];

/** Optional terminal, IDE and generic MCP clients, folded behind "Weitere Programme (optional)" so students don't mistake them for required setup. */
export const OPTIONAL_CHOICES: readonly AssistantChoice[] = [
  "claudeCode",
  "codex",
  "antigravity",
  "geminiCli",
  "other",
];

export const ASSISTANT_CHOICES: readonly AssistantChoice[] = [...STANDARD_CHOICES, ...OPTIONAL_CHOICES];

/** A value the student copies on a step's page: the connector's name or its address. */
export interface CopyValue {
  label: string;
  value: string | { kind: "url" };
}

/** One page of the guide: one thing to do, said as an instruction, then short paragraphs how. */
export interface GuideStep {
  title: string;
  /** Short paragraphs shown in order, each kept brief so the page scans cleanly. */
  lines: readonly string[];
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
  /** Known CIMD client (`KNOWN_CLIENTS`): the sign-in page may offer "In der App bestätigen" in addition to the code. DCR clients keep the code only. */
  approvable: boolean;
  /** How the student switches the connector on in a chat, once it is connected. */
  inChat: string;
  /** The vendor's own guide, for when its menus moved. */
  help: { label: string; url: string } | null;
}

/** Its name in a terminal program's list of MCP servers, where a name has no spaces. */
export const SERVER_NAME = "studium-autopilot";

const NAME_AND_URL: readonly CopyValue[] = [
  { label: "Name", value: CONNECTOR_NAME },
  { label: "Adresse", value: { kind: "url" } },
];

/** A computer without a browser (over SSH): the login prints its address, and takes back the one the browser ends on. */
const NO_BROWSER =
  "Hänge „-⁠-⁠no-⁠browser“ an den Befehl an. Öffne den angezeigten Link im Browser und kopiere am Ende die URL aus der Adresszeile zurück ins Terminal.";

/** The terminal programs' steps: open the terminal, add the connector, sign in. `name` is the program, `add` and `login` its two commands. */
function terminalSteps(
  name: string,
  add: (url: string) => string,
  login: string,
  options: { loginLead?: string; noBrowser?: boolean; afterSignIn?: string } = {},
): readonly GuideStep[] {
  return [
    {
      title: "Öffne das Terminal",
      lines: [
        "Mac: Drücke cmd + Leertaste, tippe „Terminal“ ein und drücke Enter.",
        "Windows: Öffne das Startmenü, suche nach „Terminal“ und öffne es.",
        `${name} muss auf deinem Computer bereits installiert sein.`,
      ],
    },
    {
      title: "Füge Studium Autopilot hinzu",
      lines: ["Füge diesen Befehl im Terminal ein und drücke Enter."],
      command: add,
    },
    {
      title: "Melde dich an",
      lines: [
        options.loginLead ?? "Füge auch diesen Befehl im Terminal ein und drücke Enter.",
        "Dein Browser öffnet eine Seite von Studium Autopilot. Lass sie offen und tippe unten auf „Weiter“.",
        ...(options.afterSignIn ? [options.afterSignIn] : []),
      ],
      command: () => login,
      ...(options.noBrowser === false ? {} : { aside: { label: "Ohne Browser", text: NO_BROWSER } }),
    },
  ];
}

export const GUIDES: Readonly<Record<AssistantChoice, AssistantGuide>> = {
  claude: {
    name: "Claude",
    where: "Claude-App oder claude.ai",
    steps: [
      {
        title: "Öffne Claude",
        lines: ["Öffne die Claude-App oder claude.ai und melde dich an."],
        open: { label: "claude.ai öffnen", url: "https://claude.ai" },
      },
      {
        title: "Öffne die Connectoren",
        lines: ["Öffne in Claude „Connectoren“ – in der Seitenleiste, unter „Anpassen“ oder in den „Einstellungen“."],
      },
      {
        title: "Lege einen Connector an",
        lines: ["Tippe oben auf „+“ (im Web: „+ Hinzufügen“) und wähle „Benutzerdefinierten Connector hinzufügen“."],
      },
      {
        title: "Trage Name und Adresse ein",
        lines: ["Trage „Studium Autopilot“ bei „Name“ ein und die Adresse unten bei „URL des Remote-MCP-Servers“."],
        copy: NAME_AND_URL,
      },
      {
        title: "Hinzufügen und anmelden",
        lines: [
          "Tippe in Claude auf „Weiter“ bzw. „Hinzufügen“ und starte danach bei „Studium Autopilot“ die Anmeldung („Verbinden“ oder „Jetzt anmelden“).",
          "Es öffnet sich eine Seite von Studium Autopilot. Lass sie offen und tippe unten auf „Weiter“.",
        ],
      },
    ],
    approvable: true,
    inChat: "Tippe im Chat unten links auf „+“ › „Connectoren“ und schalte Studium Autopilot ein.",
    help: { label: "Anleitung von Anthropic", url: "https://support.claude.com/de/articles/11175166" },
  },
  chatgpt: {
    name: "ChatGPT",
    where: "chatgpt.com (Pro, Business oder Edu)",
    steps: [
      {
        title: "Öffne ChatGPT",
        lines: ["Öffne chatgpt.com und melde dich an.", "Dafür brauchst du ChatGPT Pro, Business oder Edu."],
        open: { label: "chatgpt.com öffnen", url: "https://chatgpt.com" },
      },
      {
        title: "Öffne die Plugins",
        lines: ["Tippe in ChatGPT auf „Plugins“ und dann auf „+“."],
      },
      {
        title: "Lege einen Server an",
        lines: ["Tippe auf „Benutzerdefinierten MCP-Server hinzufügen“."],
      },
      {
        title: "Trage Name und Adresse ein",
        lines: [
          "Trage „Studium Autopilot“ bei „Name“ ein und die Adresse unten bei „Verbindung“.",
          "Wähle bei „Authentifizierung“ die Option „OAuth“.",
        ],
        copy: NAME_AND_URL,
      },
      {
        title: "Erstelle das Plugin",
        lines: [
          "Setze den Haken bei „Ich verstehe und möchte fortfahren“ und tippe auf „Als Plugin erstellen“.",
          "Sobald sich die Seite von Studium Autopilot öffnet, tippe unten auf „Weiter“.",
        ],
      },
    ],
    approvable: true,
    inChat: "Tippe im Chat „@“ ein und wähle Studium Autopilot.",
    help: { label: "Anleitung von OpenAI", url: "https://help.openai.com/de-de/articles/12584461" },
  },
  gemini: {
    name: "Gemini",
    where: "gemini.google.com, bisher nur in den USA",
    steps: [
      {
        title: "Öffne Gemini",
        lines: [
          "Öffne gemini.google.com am Computer und melde dich an. Nach dem Einrichten steht die Verbindung auch in der Gemini-App bereit.",
          "Hinweis: Google bietet das bisher nur in den USA an: auf Englisch, ab 18, mit einem privaten Google-Konto und eingeschaltetem Verlauf („History“). Fehlen bei dir später die „Custom apps“, verbinde stattdessen Claude oder ChatGPT.",
        ],
        open: { label: "gemini.google.com öffnen", url: "https://gemini.google.com" },
      },
      {
        title: "Öffne Connected Apps",
        lines: ["Klicke in Gemini unten auf „Settings“ und dann auf „Connected Apps“."],
      },
      {
        title: "Trage die Adresse ein",
        lines: [
          "Trage unter „Custom apps“ die Adresse unten ins Feld „Add a custom app link to get started“ ein (oder klicke auf „Add a custom app“).",
        ],
        copy: [{ label: "Adresse", value: { kind: "url" } }],
      },
      {
        title: "Anmelden",
        lines: [
          "Klicke auf „Next“ und folge den Hinweisen zur Anmeldung.",
          "Es öffnet sich eine Seite von Studium Autopilot. Lass sie offen und tippe unten auf „Weiter“.",
        ],
      },
    ],
    approvable: true,
    inChat: "Tippe im Chat „@“ ein und wähle Studium Autopilot.",
    help: { label: "Anleitung von Google", url: "https://support.google.com/gemini/answer/17209137" },
  },
  claudeCode: {
    name: "Claude Code",
    where: "Im Terminal am Computer",
    steps: terminalSteps(
      "Claude Code",
      (url) => `claude mcp add --transport http --scope user ${SERVER_NAME} ${url}`,
      `claude mcp login ${SERVER_NAME}`,
    ),
    approvable: true,
    inChat:
      "Stell einfach deine Frage – Claude Code nutzt Studium Autopilot automatisch. Mit „/mcp“ prüfst du den Status.",
    help: { label: "Anleitung von Anthropic", url: "https://code.claude.com/docs/de/mcp" },
  },
  codex: {
    name: "Codex",
    where: "Im Terminal am Computer",
    steps: terminalSteps(
      "Codex",
      (url) => `codex mcp add ${SERVER_NAME} --url ${url}`,
      `codex mcp login ${SERVER_NAME}`,
    ),
    approvable: true,
    inChat: "Stell einfach deine Frage – Codex nutzt Studium Autopilot automatisch. Mit „/mcp“ prüfst du den Status.",
    help: { label: "Anleitung von OpenAI", url: "https://learn.chatgpt.com/docs/extend/mcp?surface=cli" },
  },
  antigravity: {
    name: "Antigravity",
    where: "Im Terminal am Computer",
    steps: terminalSteps("Antigravity", (url) => `agy mcp add --type http ${SERVER_NAME} ${url}`, "/mcp", {
      loginLead:
        "Starte Antigravity mit „agy“, gib diesen Befehl ein und wähle bei „studium-autopilot“ „Authenticate“.",
      noBrowser: false,
      afterSignIn:
        "Nach der Anmeldung zeigt dir Antigravity im Browser einen Code. Kopiere ihn ins Terminal und drücke Enter.",
    }),
    approvable: true,
    inChat:
      "Stell einfach deine Frage – Antigravity nutzt Studium Autopilot automatisch. Mit „/mcp“ prüfst du den Status.",
    help: { label: "Anleitung von Google", url: "https://antigravity.google/docs/mcp" },
  },
  geminiCli: {
    name: "Gemini CLI",
    where: "Im Terminal am Computer",
    steps: terminalSteps(
      "Gemini CLI",
      (url) => `gemini mcp add --transport http --scope user ${SERVER_NAME} ${url}`,
      `/mcp auth ${SERVER_NAME}`,
      {
        loginLead: "Starte Gemini im Terminal mit „gemini“ und gib dann diesen Befehl ein.",
        noBrowser: false,
      },
    ),
    approvable: false,
    inChat:
      "Stell einfach deine Frage – Gemini CLI nutzt Studium Autopilot automatisch. Mit „/mcp list“ prüfst du den Status.",
    help: { label: "Anleitung von Google", url: "https://geminicli.com/docs/tools/mcp-server/" },
  },
  other: {
    name: "Anderer Assistent",
    where: "Andere Apps, die MCP-Server verbinden",
    steps: [
      {
        title: "Füge einen MCP-Server hinzu",
        lines: [
          "Öffne in deiner App die Einstellungen für MCP-Server und füge einen Remote-Server (über HTTP) hinzu.",
          "Trage „Studium Autopilot“ als Name und die Adresse unten ein.",
        ],
        copy: NAME_AND_URL,
      },
      {
        title: "Wähle OAuth als Anmeldung",
        lines: ["Stelle die Anmeldung auf „OAuth“. Eine Client-ID oder ein Passwort brauchst du nicht."],
      },
      {
        title: "Speichere und melde dich an",
        lines: [
          "Speichere den Server und starte die Anmeldung.",
          "Sobald sich die Seite von Studium Autopilot öffnet, tippe unten auf „Weiter“.",
        ],
      },
    ],
    approvable: false,
    inChat: "Je nach App ist Studium Autopilot direkt aktiv oder lässt sich im Chat einschalten.",
    help: null,
  },
};

/** What the student can ask first, once connected: each answered from what the snapshot holds (docs/connector.md › Tools). */
export const FIRST_QUESTIONS: readonly string[] = [
  "Was steht diese Woche an?",
  "Welche Fristen laufen bald ab?",
  "Was soll ich heute lernen?",
];
