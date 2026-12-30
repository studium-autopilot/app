/**
 * Handing the Lernplan's setup to the student's assistant (`useHandoff.ts`): which one, the task as the student would write it, and
 * the page that opens its chat with the task filled in. Neither vendor documents the link for its phone app (seen working in
 * both, 11.2026), so the task is copied too: a chat that opens empty takes it with one paste.
 */
import type { Connection } from "@studium-autopilot/connector/client";
import type { ModuleCode } from "@studium-autopilot/core";
import type { AssistantChange } from "../../state/assistantChanges";
import { choiceOf, GUIDES, OPTIONAL_CHOICES } from "../settings/assistantGuide";
import type { AssistantChoice } from "../settings/assistantGuideTypes";

export interface LinkedAssistant {
  choice: AssistantChoice;
  /** "Claude", "ChatGPT"; null for a program the app has no name for. */
  name: string | null;
  /** The chat with `task` filled in; null where only pasting works (Gemini, a program on the computer). */
  chat: ((task: string) => string) | null;
  /** How the student switches Studium Autopilot on in a chat that doesn't know it. */
  inChat: string;
  /** It may read files on the computer it runs on, where the student's own notes are. */
  files: boolean;
}

const CHATS: Partial<Record<AssistantChoice, (task: string) => string>> = {
  claude: (task) => `https://claude.ai/new?q=${encodeURIComponent(task)}`,
  chatgpt: (task) => `https://chatgpt.com/?q=${encodeURIComponent(task)}`,
};

export const assistantOf = (choice: AssistantChoice): LinkedAssistant => ({
  choice,
  name: choice === "other" ? null : GUIDES[choice].name,
  chat: CHATS[choice] ?? null,
  inChat: GUIDES[choice].inChat,
  files: OPTIONAL_CHOICES.includes(choice),
});

/** The assistants the student confirmed, those whose chat opens with the task first; two connections of one count once. */
export function linkedAssistants(connections: readonly Connection[]): LinkedAssistant[] {
  const found = new Set<AssistantChoice>();
  for (const connection of connections) {
    if (connection.new || connection.ended !== null) continue;
    found.add(choiceOf(connection));
  }
  return [...found].map(assistantOf).sort((a, b) => Number(b.chat !== null) - Number(a.chat !== null));
}

/**
 * Hands `task` over: copied, and the chat opened with it where the assistant has one. "failed": neither worked, so the assistant
 * has nothing to do and the page must not wait for it.
 */
export async function handOver(
  task: string,
  chat: LinkedAssistant["chat"],
  by: { copy: (text: string) => Promise<boolean>; open: (url: string) => Promise<unknown> },
): Promise<"chat" | "copied" | "failed"> {
  const copied = await by.copy(task);
  const opened =
    chat !== null &&
    (await by.open(chat(task)).then(
      () => true,
      () => false,
    ));
  return opened ? "chat" : copied ? "copied" : "failed";
}

/**
 * The modules an assistant entered something for since it was asked, in that order; `changes` newest first, as the store has them.
 * A change that only names what it couldn't enter (a chapter the list no longer has, one the student decided since) is none.
 */
export function enteredSince(
  changes: readonly Pick<AssistantChange, "appliedAt" | "module" | "rows" | "added">[],
  since: number,
): ModuleCode[] {
  const applied = changes.filter((c) => c.appliedAt >= since && (c.rows.length > 0 || c.added));
  return [...new Set(applied.reverse().flatMap((c) => (c.module ? [c.module] : [])))];
}

/**
 * The task: gather what the student's data say of their progress, propose a stand per module, ask once about all of them, and write
 * only what they confirmed. The proposal comes first so that the student corrects instead of filling in a form by chat; a chapter
 * list waits for the answer because it takes its ticks along and can't be sent twice.
 */
export function setupTask(without: readonly ModuleCode[], files = false): string {
  const missing = without.join(", ");
  return [
    "Füll mit mir meinen Lernplan in Studium Autopilot aus.",
    "Sieh zuerst selbst nach, was du über meinen Lernstand findest: Kapitel und Haken im Lernplan, meine Karteikarten je Modul und " +
      "wie gut sie sitzen, meine To-dos und welche Folien schon da sind. Nimm dazu, was du aus unseren Chats weißt." +
      (files
        ? " Frag mich auch, in welchem Ordner auf diesem Computer meine Mitschriften liegen, und sieh dort nach."
        : "") +
      (missing ? ` Für ${missing} fehlen Kapitel: Such die Gliederung in meinen Unterlagen.` : ""),
    "Schreib mir dann in einer Nachricht je Modul, bis zu welchem Kapitel ich den Stoff wohl verstanden habe und woran du das " +
      "siehst. Wo du nichts findest, frag mich. Ich antworte dir kurz. Leg vorher nichts an und hake nichts ab, auch keine Kapitelliste.",
    "Bin ich bei einem Kapitel unsicher, stell mir zwei kurze Fragen aus meinen Unterlagen.",
    "Trag erst nach meiner Antwort ein, und nur, was ich verstanden habe." +
      (missing ? ` Leg dabei die Kapitellisten für ${missing} an.` : ""),
    "Sag mir zum Schluss in zwei Sätzen, womit ich anfange, und schick mich zurück in die App.",
  ].join("\n");
}
