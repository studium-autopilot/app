/**
 * What the phone's notification says for a file request (docs/connector.md › Files › Push): who asks, as the app names the
 * connection in Einstellungen › KI-Assistenten, and the prompt the student taps to send the file. Never a title, document, course
 * or page (the lock screen, AGENTS.md rule 10); a registered program's host is its own word, so it isn't shown.
 */
import type { FileWake } from "@studium-autopilot/connector";

/** The category the app registers for this notification. */
export const NOTICE_CATEGORY = "CONNECTOR_FILE_REQUEST";

/** The assistant as the consent page and the app name it: a known client by its host, its program by its publisher. */
export function assistantName(assistant: FileWake["assistant"]): string {
  switch (assistant.kind) {
    case "web":
      return assistant.host;
    case "local":
      return `Das Programm von ${assistant.host}`;
    case "registered":
      return "Ein unbekanntes Programm";
  }
}

/** The alert's text: the prompt to tap. */
export const noticeBody = (assistant: string): string => `${assistant} möchte eine Unterlage, tippen zum Senden`;

/** Seconds left before a request expires, bounded to `[0, maxS]`, so a late retry never outlives D1's row. */
export const remainingSeconds = (expiresAt: number, nowMs: number, maxS = 3_600): number => Math.max(0, Math.min(maxS, Math.ceil((expiresAt - nowMs) / 1000)));
