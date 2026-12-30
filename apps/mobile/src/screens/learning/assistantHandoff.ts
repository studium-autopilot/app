/**
 * Handing the Lernplan's setup to a linked assistant (`PlanSetupAssistant`): which one, the task as the student would write it, and
 * the page that opens its chat with the task filled in. Neither vendor documents the link for its phone app (seen working in
 * both, 11.2026), so the task is copied too: a chat that opens empty takes it with one paste.
 */
import type { Connection } from "@studium-autopilot/connector/client";
import type { ModuleCode } from "@studium-autopilot/core";
import { GUIDES } from "../settings/assistantGuide";

export interface LinkedAssistant {
  /** "Claude", "ChatGPT"; null for a program the app has no name for. */
  name: string | null;
  /** The chat with `task` filled in; null where only pasting works (a program on the computer). */
  chat: ((task: string) => string) | null;
}

const CHATS: Readonly<Record<string, (task: string) => string>> = {
  "claude.ai": (task) => `https://claude.ai/new?q=${encodeURIComponent(task)}`,
  "chatgpt.com": (task) => `https://chatgpt.com/?q=${encodeURIComponent(task)}`,
};

/** The assistants the student confirmed, those whose chat opens with the task first; two connections of one count once. */
export function linkedAssistants(connections: readonly Connection[]): LinkedAssistant[] {
  const found = new Map<string, LinkedAssistant>();
  for (const connection of connections) {
    if (connection.new || connection.ended !== null) continue;
    const web = connection.kind === "web";
    const guide = web ? Object.values(GUIDES).find((g) => g.host === connection.client) : undefined;
    const name = guide?.name ?? null;
    found.set(name ?? "", { name, chat: (web && CHATS[connection.client]) || null });
  }
  return [...found.values()].sort((a, b) => Number(b.chat !== null) - Number(a.chat !== null));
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

/** The task: read, ask module by module, check a doubt with questions from the student's own material, then write. */
export function setupTask(without: readonly ModuleCode[]): string {
  return [
    "Richte mit mir meinen Lernplan in Studium Autopilot ein.",
    "Lies zuerst meinen Lernplan mit den Kapiteln.",
    ...(without.length
      ? [
          `Für ${without.join(", ")} fehlen Kapitel: Such die Gliederung in meinen Unterlagen und leg die Kapitelliste an, wenn du das kannst.`,
        ]
      : []),
    "Frag mich dann ein Modul nach dem anderen, bis wohin ich den Stoff verstanden habe.",
    "Wenn ich unsicher bin, stell mir zwei kurze Fragen aus meinen Unterlagen zu dem Kapitel und entscheide danach mit mir.",
    "Hake nur ab, was ich verstanden habe, und sag mir am Ende in zwei Sätzen, womit ich anfangen soll.",
  ].join(" ");
}
