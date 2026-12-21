/**
 * The words of the Windows app's "Mit deinen Geräten verbinden" (`JoinSheet.tsx`, docs/screens.md › First start) beside the relay's
 * consent, which is the iPhone's worded for a device that joins (`relayConsentParts("joins")`): where the code comes from, a hint
 * while what is typed can't be one, and the sheet's answer to the join.
 */
import type { JoinOutcome } from "../../state/relay";
import { connectedText, RELAY_FAILURE_TEXT } from "../settings/relayText";

/** Where the code comes from: a PC joins a sync an iPhone or iPad set up. */
export const SET_UP_ON_PHONE_FIRST =
  "Richte den Abgleich zuerst auf deinem iPhone oder iPad ein und gib hier den Code ein.";

/** Under the field while what is typed can't be a code: 20 letters and digits, as the other device shows them. */
export const CODE_HINT = "Der Code hat 20 Zeichen, Buchstaben und Ziffern, wie dein anderes Gerät ihn zeigt.";

/**
 * Whether the welcome offers "Ich nutze die App schon auf einem anderen Gerät": in the Windows app (its screens), and only where
 * the build has the relay (`settings.relay.supported`, as Einstellungen shows the relay's rows). A build without it would take a
 * code and consent only to answer "noch nicht".
 */
export const welcomeOffersJoin = (desktopScreens: boolean, relay: { supported: boolean }): boolean =>
  desktopScreens && relay.supported;

/**
 * Whether the welcome offers "Von Obsidian umsteigen": not in the Windows app, which registers no `studiumautopilot://` link, so
 * Obsidian's answer (`useObsidianLink`) could never reach it, and an Obsidian on the PC would take the request and send nothing back.
 */
export const welcomeOffersObsidian = (desktopScreens: boolean): boolean => !desktopScreens;

/** What the sheet says to the join's outcome; a build without the relay (`unsupported`) can't join yet. */
export function joinAnswerText(outcome: JoinOutcome): string {
  if (outcome.kind === "joined") return connectedText(outcome.by);
  if (outcome.reason === "unsupported")
    return "Verbinden geht mit dieser Version der App noch nicht. Ein Update bringt es.";
  return RELAY_FAILURE_TEXT[outcome.reason];
}
