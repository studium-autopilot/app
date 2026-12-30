/**
 * The setup guide of "KI-Assistent verbinden" (`AssistantSheet.tsx`): for each assistant the student can pick, the things to do
 * in it, one per page, for someone who never heard of a connector (Philip, 10.12.: "Do not focus on what's happening but on what
 * the user has to do"). The content is `assistantGuideApps.ts` and `assistantGuideTools.ts`.
 */
import type { Connection } from "@studium-autopilot/connector/client";
import { CHATGPT, CLAUDE, GEMINI } from "./assistantGuideApps";
import { TOOL_GUIDES } from "./assistantGuideTools";
import type { AssistantChoice, AssistantGuide, GuideStep, GuideTrouble } from "./assistantGuideTypes";
import { CONNECTOR_NAME } from "./assistantShots";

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

export const GUIDES: Readonly<Record<AssistantChoice, AssistantGuide>> = {
  claude: CLAUDE,
  chatgpt: CHATGPT,
  gemini: GEMINI,
  ...TOOL_GUIDES,
};

/** The assistant a stored setup names, or null when this version doesn't know it. */
export const choiceNamed = (name: string): AssistantChoice | null =>
  ASSISTANT_CHOICES.find((choice) => choice === name) ?? null;

/** The assistant behind a connection, by the host the server names; "other" for one without (a program on the computer, Gemini). */
export const choiceOf = ({ kind, client }: Pick<Connection, "kind" | "client">): AssistantChoice =>
  ASSISTANT_CHOICES.find((choice) => kind === "web" && GUIDES[choice].host === client) ?? "other";

/** The steps of an assistant's way: through its link, or by hand where it has such a way. */
export const stepsOf = (choice: AssistantChoice, byHand: boolean): readonly GuideStep[] =>
  (byHand ? GUIDES[choice].byHand : undefined) ?? GUIDES[choice].steps;

/** What goes to the student's computer: the page to open and, unless its link carries them, name and address. Never a code. */
export function computerMessage(choice: AssistantChoice, page: string, url: string): string {
  const title = `${CONNECTOR_NAME} mit ${GUIDES[choice].name} verbinden: Öffne am Computer`;
  return page.includes(encodeURIComponent(url))
    ? `${title} ${page}`
    : [title, page, `Name: ${CONNECTOR_NAME}`, `Adresse: ${url}`].join("\n");
}

/** What can go wrong with the code, on our sign-in page or before it. */
export const codeTroubles = (choice: AssistantChoice): readonly GuideTrouble[] => [
  {
    question: "Die Seite ist zu oder zeigt einen Fehler?",
    answer: `Starte die Anmeldung in ${choice === "other" ? "deiner App" : GUIDES[choice].name} noch einmal. Der Code hier bleibt derselbe.`,
  },
  {
    question: "Der Code ist abgelaufen?",
    answer: "Dann steht oben „Neuer Code“. Tippe darauf und gib den neuen auf der Seite ein.",
  },
  {
    question: "Mit dem falschen Konto angemeldet?",
    answer: "Gib den Code nicht ein. Schließe die Seite, wechsle das Konto und füge Studium Autopilot dort hinzu.",
  },
];

/** What the student can ask first, once connected: each answered from what the snapshot holds (docs/connector.md). */
export const FIRST_QUESTIONS: readonly string[] = [
  "Was steht diese Woche an?",
  "Welche Fristen laufen bald ab?",
  "Was soll ich heute lernen?",
];
