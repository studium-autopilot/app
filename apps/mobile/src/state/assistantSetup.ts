/**
 * Where the student stands in "KI-Assistent verbinden" (`AssistantSheet.tsx`), kept on this device because the guide sends them
 * out of the app: the system may end the app meanwhile, and they come back to the step they left (Philip, 24.12.: "It should guide
 * you through"). Never the pairing code, which nothing keeps.
 */
import type { Connection } from "@studium-autopilot/connector/client";

export interface AssistantSetup {
  /** The assistant picked, as `assistantGuide.ts` names it; one a later version dropped is ignored there. */
  choice: string;
  /** The way without the assistant's link. */
  byHand: boolean;
  /** The step on screen, from 1; one past the last is the code's page. */
  at: number;
  /** The step's link was opened already: the page offers the next step first. */
  opened: boolean;
  /** The connections there were when the guide began: any other one is what it was for. */
  before: readonly string[];
  savedAt: number;
}

/** A setup left longer than this is not the one the student comes back for. */
export const SETUP_KEPT_MS = 86_400_000;

/** The setup to go on with: on a linked device, not too old, and its connection hasn't come yet. */
export function setupToResume(
  connector: { linked: boolean; setup: AssistantSetup | null; connections: readonly Connection[] },
  now: number,
): AssistantSetup | null {
  const { linked, setup, connections } = connector;
  if (!linked || !setup || now - setup.savedAt >= SETUP_KEPT_MS) return null;
  const came = connections.some((connection) => connection.ended === null && !setup.before.includes(connection.id));
  return came ? null : setup;
}
