/**
 * The guides of the developer tools and of any other MCP client. Claude Code and Codex are added in the terminal: their steps are
 * the two commands, checked on 24.12.2026 against `claude mcp --help` 2.1.355, `codex mcp --help` 0.164.0 and the
 * vendors' docs (`help`), which Antigravity's and Gemini CLI's rest on alone. All sign in with their own OAuth login.
 */
import { NAME_AND_URL } from "./assistantGuideApps";
import type { AssistantChoice, AssistantGuide, GuideStep } from "./assistantGuideTypes";
import { otherForm } from "./assistantShots";

/** Its name in a terminal program's list of MCP servers, where a name has no spaces. */
export const SERVER_NAME = "studium-autopilot";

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

export const TOOL_GUIDES: Readonly<Record<Exclude<AssistantChoice, "claude" | "chatgpt" | "gemini">, AssistantGuide>> =
  {
    claudeCode: {
      name: "Claude Code",
      needs: "Im Terminal am Computer",
      place: "computer",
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
      needs: "Im Terminal am Computer",
      place: "computer",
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
      needs: "Im Terminal am Computer",
      place: "computer",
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
      needs: "Im Terminal am Computer",
      place: "computer",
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
      needs: "Andere Apps, die MCP-Server verbinden",
      place: "here",
      steps: [
        {
          title: "Füge einen MCP-Server hinzu",
          shot: otherForm("address"),
          lines: [
            "Öffne in deiner App die Einstellungen für MCP-Server und füge einen Remote-Server (über HTTP) hinzu.",
            "Trage „Studium Autopilot“ als Name und die Adresse unten ein.",
          ],
          copy: NAME_AND_URL,
        },
        {
          title: "Wähle OAuth als Anmeldung",
          shot: otherForm("login"),
          lines: ["Stelle die Anmeldung auf „OAuth“. Eine Client-ID oder ein Passwort brauchst du nicht."],
        },
        {
          title: "Speichere und melde dich an",
          shot: otherForm("save"),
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
