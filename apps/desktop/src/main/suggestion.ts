/**
 * "Fehlt etwas?" in the Windows app (docs/desktop.md): the main process sends the one request the page may ask for besides the
 * university, its mail servers and the central data. The page gives the body alone; the address is this file's, so no page can
 * name another. As the phones' (`expoTransport.ts`, `postJson`): no cookies, no redirect followed, 15 s at most.
 */
import { SUGGESTION_URL } from "@studium-autopilot/core";

const TIMEOUT_MS = 15_000;

export type SuggestionFetch = (
  url: string,
  init: {
    method: "POST";
    headers: Record<string, string>;
    body: string;
    credentials: "omit";
    redirect: "error";
    signal: AbortSignal;
  },
) => Promise<{ status: number }>;

/** Sends one request's JSON: the receiver's HTTP status, or null when nothing arrived there. */
export const createSuggestionPost =
  (fetch: SuggestionFetch) =>
  async (json: string): Promise<number | null> => {
    try {
      const answer = await fetch(SUGGESTION_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: json,
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      return answer.status;
    } catch {
      return null;
    }
  };
