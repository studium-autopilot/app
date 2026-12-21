/**
 * The words of the approval sheet (`ApprovalSheet.tsx`, `/ki-bestaetigen`, docs/connector.md › Approving in the app): who asks,
 * named as the connector's page names it, what Ja gives, the warning against a link someone else sent, and why a request can't
 * be answered, each reason in its own words.
 */
import type { ApprovalRequest } from "@studium-autopilot/connector/client";
import type { ApprovalProblem } from "../../services/connector/approval";
import { placesFullLine } from "./assistantText";

/** The head under „Verbinden mit“: the name in large type and the lines under it, word for word as the page shows them. */
export function approvalHead(request: Pick<ApprovalRequest, "client" | "kind" | "to">): {
  name: string;
  lines: string[];
} {
  if (request.kind === "local")
    return { name: "ein Programm auf deinem Rechner", lines: [`Herausgeber: ${request.client}`] };
  return { name: request.client, lines: request.to !== null ? [`Der Zugang geht an: ${request.to}`] : [] };
}

/** What Ja gives, in one sentence. */
export function approvalGives(request: Pick<ApprovalRequest, "client" | "kind">): string {
  const who = request.kind === "local" ? `Das Programm von ${request.client}` : request.client;
  return `${who} kann dann dein Studium lesen und ändern, was du beim Verbinden erlaubt hast.`;
}

/** Against the one-tap phishing: only a sign-in the student started themselves. */
export const APPROVAL_WARNING =
  "Tippe nur auf Ja, wenn du diese Anmeldung gerade selbst begonnen hast. Hat dir jemand einen Link oder QR-Code geschickt, tippe auf Nein.";

/** Every place is taken: why Ja isn't offered, and what to do. */
export const approvalFull = (maxConnections: number): string =>
  `${placesFullLine(maxConnections)}. Trenne erst eine Verbindung in Einstellungen › KI-Assistenten.`;

/** After the answer: where it goes on. */
export const APPROVED = { title: "Bestätigt", text: "Wechsle zurück in den Browser, dort geht es weiter." } as const;
export const DECLINED = {
  title: "Abgelehnt",
  text: "Die Anmeldung im Browser ist beendet. Es ist nichts verbunden.",
} as const;

/** A device without a link: the consent first, then the question. */
export const APPROVAL_FIRST_LINK =
  "Diese App ist noch mit keinem KI-Assistenten verbunden. Lies zuerst, was er darf; danach bestätigst du die Anmeldung.";

/** Why the request can't be answered here, and what to do: no two the same (`approvalText.test.ts`). */
export function approvalStopText(problem: Exclude<ApprovalProblem, "unlinked">): string {
  switch (problem) {
    case "unsupported":
      return "Auf diesem Gerät nicht möglich.";
    case "expired":
      return "Diese Anmeldung ist abgelaufen. Starte sie im Browser neu.";
    case "answered":
      return "Diese Anmeldung wurde schon beantwortet, hier oder auf einem anderen Gerät.";
    case "full":
      return "Alle Plätze für Verbindungen sind belegt. Trenne erst eine Verbindung in Einstellungen › KI-Assistenten.";
    case "invalid":
      return "Dieser Link gehört zu keiner Anmeldung. Öffne ihn über die Seite, die dein Assistent geöffnet hat.";
    // An answer counts as one of the link's 20 codes a day: a code would be refused too.
    case "limited":
      return "Für heute gibt es keine Bestätigungen und Codes mehr. Versuch es morgen wieder.";
    case "offline":
      return "Keine Verbindung zum Server. Versuch es gleich noch einmal.";
    case "gone":
      return "Die Verbindung wurde auf dem Server gelöscht. Verbinde deinen Assistenten neu.";
    case "refused":
      return "Bestätigen ist gerade nicht möglich. Gib im Browser den Code aus der App ein.";
  }
}

/** The reasons a try again may change; the others end the sheet. */
export const approvalRetries = (problem: ApprovalProblem): boolean => problem === "offline" || problem === "refused";
