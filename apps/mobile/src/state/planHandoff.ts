/**
 * The Lernplan's setup, handed to the student's assistant (`screens/learning/useHandoff.ts`): kept on this device, because the
 * chat is in another app and the system may end this one meanwhile. Back on the Lernplan the page still says whose turn it is and
 * fills as the answers come, rather than offering the same again.
 */
import type { Connection } from "@studium-autopilot/connector/client";
import { choiceNamed, choiceOf, GUIDES } from "../screens/settings/assistantGuide";

export interface PlanHandoff {
  /** The assistant, as `assistantGuide.ts` names it; one a later version dropped is ignored there. */
  choice: string;
  /** When the student opened its chat. */
  at: number;
}

/** A conversation left longer than this is not the one the student comes back from. */
export const HANDOFF_KEPT_MS = 86_400_000;

/**
 * The handoff that still counts: not too old, and the assistant it names is connected, also one whose "Warst du das?" is still
 * open. One the server names no host for (Gemini, a program on the computer) is any such connection.
 */
export function openHandoff(
  connector: { linked: boolean; handoff: PlanHandoff | null; connections: readonly Connection[] },
  now: number,
): PlanHandoff | null {
  const { linked, handoff, connections } = connector;
  if (!linked || !handoff || now - handoff.at >= HANDOFF_KEPT_MS) return null;
  const choice = choiceNamed(handoff.choice);
  const named = choice && GUIDES[choice].host ? choice : "other";
  return connections.some((connection) => connection.ended === null && choiceOf(connection) === named) ? handoff : null;
}
