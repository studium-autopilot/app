/**
 * The guides of the assistants students know: Claude, ChatGPT, Gemini. Each opens the exact page the setup happens on, not the
 * start page, and says per step where the student is, what they see and what they tap (Philip, 24.12.: "It assumes you already
 * know where the add custom connector settings live. It should guide you through instead"). Labels and plans as the vendors' help
 * pages had them on 24.12.2026 (`assistantShots.ts` names the pages); each guide links its vendor's own for when they moved.
 */
import type { AssistantGuide, CopyValue, GuideStep, GuideTrouble } from "./assistantGuideTypes";
import {
  CHATGPT_CREATE,
  CHATGPT_FORM,
  CHATGPT_INSTALL,
  CHATGPT_MENU,
  CLAUDE_CONNECT,
  CLAUDE_EMPTY,
  CLAUDE_FILLED,
  CLAUDE_MENU,
  CONNECTOR_NAME,
  GEMINI_ADDRESS,
  GEMINI_NEXT,
} from "./assistantShots";

export const NAME_AND_URL: readonly CopyValue[] = [
  { label: "Name", value: CONNECTOR_NAME },
  { label: "Adresse", value: { kind: "url" } },
];

/** Where every way ends: our own sign-in page, which the next page of the guide is about. */
const OUR_PAGE =
  "Danach öffnet sich eine Seite von Studium Autopilot. Lass sie offen, komm hierher zurück und tippe auf „Weiter“.";

/**
 * Claude's documented install link: it opens the dialog with name and address filled in, and the student checks and confirms. On
 * an iPhone with the Claude app it opens there (Philip, 24.12.). A sign-in on the way can lose the values
 * (github.com/anthropics/claude-ai-mcp/issues/895): then a second tap on the link helps.
 */
export const claudeLink = (url: string): string =>
  `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=${encodeURIComponent(CONNECTOR_NAME)}&connectorUrl=${encodeURIComponent(url)}`;

const CLAUDE_REFUSED: GuideTrouble = {
  question: "Claude lässt dich nichts hinzufügen?",
  answer:
    "Mit einem kostenlosen Konto geht nur ein eigener Connector: Entferne erst den alten. In einem Team- oder Enterprise-Konto muss ihn jemand mit Inhaberrolle hinzufügen.",
};

const CLAUDE_CONNECT_STEP: GuideStep = {
  title: "Melde dich an",
  where: "in Claude",
  lines: ["Steht bei „Studium Autopilot“ ein Knopf „Verbinden“, tippe darauf."],
  shot: CLAUDE_CONNECT,
  after: OUR_PAGE,
  troubles: [
    {
      question: "Studium Autopilot fehlt in der Liste?",
      answer: "Dann ist es noch nicht hinzugefügt. Geh hier einen Schritt zurück und öffne Claude noch einmal.",
    },
    {
      question: "Falsches Claude-Konto?",
      answer: "Melde dich in Claude mit dem richtigen Konto an und geh hier einen Schritt zurück.",
    },
  ],
};

export const CLAUDE: AssistantGuide = {
  name: "Claude",
  needs: "Auch mit kostenlosem Konto",
  place: "here",
  host: "claude.ai",
  steps: [
    {
      title: "Füge Studium Autopilot hinzu",
      where: "in Claude",
      lines: [
        "Tippe auf „In Claude öffnen“. Claude zeigt dir ein Fenster, in dem Name und Adresse schon stehen.",
        "Tippe dort auf „Hinzufügen“. Steht da erst „Weiter“, tippe zuerst darauf.",
      ],
      open: { label: "In Claude öffnen", page: claudeLink },
      shot: CLAUDE_FILLED,
      after:
        "Danach steht „Studium Autopilot“ in Claude bei den Connectoren. So nennt Claude Verbindungen zu anderen Apps.",
      troubles: [
        {
          question: "Klappt der Link nicht?",
          answer:
            "Musstest du dich erst anmelden, tippe noch einmal auf „In Claude öffnen“. Bleibt das Fenster leer oder weg, geht es auch von Hand.",
          action: "byHand",
        },
        {
          question: "Falsches Claude-Konto?",
          answer: "Melde dich in Claude mit dem richtigen Konto an und tippe hier noch einmal auf „In Claude öffnen“.",
        },
        CLAUDE_REFUSED,
        {
          question: "Lieber am Computer?",
          answer: "Schick dir den Link und öffne ihn dort im Browser. Danach geht es hier mit „Weiter“ weiter.",
          action: "send",
        },
      ],
    },
    CLAUDE_CONNECT_STEP,
  ],
  byHand: [
    {
      title: "Öffne die Connectoren",
      where: "in Claude",
      lines: [
        "Tippe auf „Connectoren öffnen“ und melde dich an, falls Claude danach fragt.",
        "Tippe dort auf „+ Hinzufügen“ (oder nur „+“) und dann auf „Benutzerdefinierten Connector hinzufügen“.",
      ],
      open: { label: "Connectoren öffnen", page: () => "https://claude.ai/customize/connectors" },
      shot: CLAUDE_MENU,
      after: "Danach öffnet sich ein Fenster mit einem leeren Feld.",
      troubles: [
        {
          question: "Landest du woanders?",
          answer:
            "Öffne auf Claudes Startseite die Seitenleiste, dann „Anpassen“ (im neuen Design „Plugins“) und dort „Connectoren“.",
        },
        CLAUDE_REFUSED,
      ],
    },
    {
      title: "Trage die Adresse ein",
      where: "in Claude",
      lines: [
        "Füge die Adresse in das Feld ein und tippe auf „Weiter“.",
        "Prüfe, ob als Name „Studium Autopilot“ dasteht, und tippe auf „Hinzufügen“.",
      ],
      shot: CLAUDE_EMPTY,
      copy: NAME_AND_URL,
      after: "Danach steht „Studium Autopilot“ bei deinen Connectoren.",
      troubles: [
        {
          question: "Claude kennt die Adresse schon?",
          answer: "Dann ist Studium Autopilot schon hinzugefügt. Tippe hier auf „Weiter“.",
        },
        {
          question: "Claude findet den Server nicht?",
          answer: "Kopiere die Adresse noch einmal. Sie beginnt mit „https://“ und endet mit „/mcp“.",
        },
      ],
    },
    CLAUDE_CONNECT_STEP,
  ],
  approvable: true,
  inChat: "Tippe im Chat unten links auf „+“, dann auf „Connectors“ und schalte Studium Autopilot ein.",
  help: { label: "Anleitung von Anthropic", url: "https://support.claude.com/de/articles/11175166" },
};

export const CHATGPT: AssistantGuide = {
  name: "ChatGPT",
  needs: "Laut OpenAI nur mit Business, Enterprise oder Edu",
  place: "computer",
  host: "chatgpt.com",
  steps: [
    {
      title: "Öffne die Plugins",
      where: "auf chatgpt.com",
      lines: [
        "Öffne im Browser „chatgpt.com/plugins“ und melde dich an.",
        "Klicke auf „+“ und dann auf „Benutzerdefinierten MCP-Server hinzufügen“.",
      ],
      open: { label: "chatgpt.com/plugins öffnen", page: () => "https://chatgpt.com/plugins" },
      shot: CHATGPT_MENU,
      after: "Danach siehst du ein Formular.",
      troubles: [
        {
          question: "Der Menüpunkt fehlt?",
          answer:
            "Dann darf dein Konto das nicht: In Business können es nur Admins und Inhaber, in Enterprise und Edu nur Freigeschaltete. Mit Claude geht es auch kostenlos.",
        },
        {
          question: "Falsches Konto?",
          answer: "Wechsle in ChatGPT das Konto oder den Workspace und öffne „chatgpt.com/plugins“ noch einmal.",
        },
        {
          question: "Kein Computer da?",
          answer:
            "ChatGPT erlaubt diesen Schritt nur in der Webversion. Claude kannst du auch ohne Computer verbinden.",
        },
      ],
    },
    {
      title: "Fülle das Formular aus",
      where: "auf chatgpt.com",
      lines: [
        "Trage bei „Name“ und „Verbindung“ ein, was unten steht. Hast du dir die Seite geschickt, kopiere beides aus der Nachricht.",
        "Wähle bei „Authentifizierung“ die Option „OAuth“.",
      ],
      shot: CHATGPT_FORM,
      copy: NAME_AND_URL,
      troubles: [
        {
          question: "ChatGPT fragt nach einem Tunnel?",
          answer: "Den brauchst du nicht. Trage bei „Verbindung“ nur die Adresse ein.",
        },
      ],
    },
    {
      title: "Erstelle das Plugin",
      where: "auf chatgpt.com",
      lines: ["Setze unten den Haken bei „Ich verstehe und möchte fortfahren“ und klicke auf „Als Plugin erstellen“."],
      shot: CHATGPT_CREATE,
      after: "Danach steht „Studium Autopilot“ bei deinen Plugins.",
      troubles: [
        {
          question: "Kommt eine Fehlermeldung?",
          answer: "Prüfe die Adresse: Sie beginnt mit „https://“ und endet mit „/mcp“.",
        },
      ],
    },
    {
      title: "Installiere es und melde dich an",
      where: "auf chatgpt.com",
      lines: [
        "Öffne bei den Plugins „Studium Autopilot“ und klicke auf „Plugin installieren“.",
        "Fragt ChatGPT danach, klicke auf „Verbinden“.",
      ],
      shot: CHATGPT_INSTALL,
      after: OUR_PAGE,
      troubles: [
        {
          question: "Es öffnet sich keine Seite?",
          answer:
            "Öffne in ChatGPT „Einstellungen“, „Plugins“, dann „Studium Autopilot“ und klicke dort auf „Verbinden“.",
        },
      ],
    },
  ],
  approvable: true,
  inChat: "Starte einen neuen Chat, tippe „@“ ein und wähle Studium Autopilot.",
  help: { label: "Anleitung von OpenAI", url: "https://help.openai.com/de-de/articles/12584461" },
};

export const GEMINI: AssistantGuide = {
  name: "Gemini",
  needs: "Bisher nur in den USA, auf Englisch und ab 18",
  place: "computer",
  steps: [
    {
      title: "Trage die Adresse ein",
      where: "auf gemini.google.com",
      lines: [
        "Öffne im Browser „gemini.google.com/\u200bapps“ und melde dich mit deinem privaten Google-Konto an.",
        "Trage unter „Custom apps“ die Adresse in das Feld „Add a custom app link to get started“ ein.",
      ],
      open: { label: "gemini.google.com/apps öffnen", page: () => "https://gemini.google.com/apps" },
      shot: GEMINI_ADDRESS,
      copy: [{ label: "Adresse", value: { kind: "url" } }],
      troubles: [
        {
          question: "„Custom apps“ fehlt?",
          answer:
            "Google bietet das bisher nur in den USA an, auf Englisch, ab 18 und mit eingeschaltetem Verlauf („History“). Verbinde sonst Claude oder ChatGPT.",
        },
        {
          question: "Das Feld fehlt?",
          answer: "Hast du schon eine eigene App verbunden, klicke stattdessen auf „Add a custom app“.",
        },
        {
          question: "Landest du woanders?",
          answer: "Klicke in Gemini unten auf „Settings“ und dann auf „Connected Apps“.",
        },
        {
          question: "Falsches Konto?",
          answer: "Mit einem Konto von Uni oder Arbeit geht es nicht. Wechsle zu deinem privaten Google-Konto.",
        },
      ],
    },
    {
      title: "Melde dich an",
      where: "auf gemini.google.com",
      lines: ["Klicke auf „Next“ und folge den Hinweisen."],
      shot: GEMINI_NEXT,
      after: OUR_PAGE,
      troubles: [
        {
          question: "Kommt eine Fehlermeldung?",
          answer: "Prüfe die Adresse: Sie beginnt mit „https://“ und endet mit „/mcp“.",
        },
      ],
    },
  ],
  approvable: true,
  inChat: "Tippe im Chat „@“ ein und wähle Studium Autopilot. Das geht dann auch in der Gemini-App.",
  help: { label: "Anleitung von Google", url: "https://support.google.com/gemini/answer/17209137" },
};
