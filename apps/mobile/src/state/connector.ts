/**
 * The AI connector's part of the store contract (`store.ts`): what Einstellungen › KI-Assistenten, the "Neue Verbindung" alert and
 * a deck an assistant sent (Karteikarten, `/ki-stapel`) show, and what they can do (`services/connector/`, `services/sentDecks.ts`).
 * Pairing codes are not in the snapshot: an action returns one to the sheet that shows it, and nothing keeps it.
 */
import type { Connection, DeckNote } from "@studium-autopilot/connector/client";
import type { DeckId, KeptLineCode, ModuleCode } from "@studium-autopilot/core";
import type { ConnectorProblem, PackProblem } from "../data/deviceRepo";
import type { ApprovalAnswered, ApprovalLook } from "../services/connector/approval";
import type { CodeOutcome } from "../services/connector/link";
import type { AssistantReminder } from "./assistantReminder";
import type { AssistantSetup } from "./assistantSetup";
import type { PlanHandoff } from "./planHandoff";

export interface ConnectorSnapshot {
  /** This device can link (App Attest, and a connector in this build); false on the Simulator, a Mac, an old binary. */
  available: boolean;
  /** A live link is in the Keychain. */
  linked: boolean;
  /** The MCP address the student adds to the assistant. */
  url: string;
  /** As the server last listed them; [] while not linked. */
  connections: readonly Connection[];
  /** The link's places for connections, as the server last said: "full" in Einstellungen and the code sheet. */
  maxConnections: number;
  /** The last answer of any kind, the last upload taken. */
  contactAt: number | null;
  uploadAt: number | null;
  /** When the server deletes everything unless the app sends something before. */
  deletedAfter: number | null;
  problem: ConnectorProblem | null;
  /** "Alle trennen und löschen" waits for the server. */
  deleting: boolean;
  /** A deck an assistant sent that waits for the student (at most one): never taken or discarded; [] while not linked. */
  decks: readonly SentDeckRow[];
  /**
   * The consent version the link was agreed to or told of, while it is older than `CONSENT_VERSION`: tell the student once what
   * the consent says now (`consentNotice(from)`, `consentNoticeSeen`). Null when nothing is due or not linked.
   */
  consentNotice: number | null;
  /**
   * The documents' text on the server (docs/connector.md): the last pack it took, what it held, what kept the
   * next from going. Null while not linked or before the student saw consent 5 (the app sends none then).
   */
  text: DocumentTextView | null;
  /** The flashcards on the server, likewise; null before the student saw consent 8. */
  cards: CardPackView | null;
  /** Heute's card asking to link an assistant (`state/assistantReminder.ts`); null where it never shows now. */
  reminder: AssistantReminder | null;
  /** The setup guide as the student left it; `setupToResume` (`state/assistantSetup.ts`) says whether it still counts. */
  setup: AssistantSetup | null;
  /** The Lernplan's setup as last handed to an assistant; `openHandoff` (`state/planHandoff.ts`) says whether it still counts. */
  handoff: PlanHandoff | null;
}

export interface DocumentTextView {
  /** The server's time of the last pack it took; null before the first. */
  at: number | null;
  documents: number;
  /** Left out of it for the cap (the oldest). */
  left: number;
  problem: PackProblem | null;
}

export interface CardPackView {
  at: number | null;
  /** Decks in it with their cards, and left out of it for the cap. */
  decks: number;
  left: number;
  problem: PackProblem | null;
}

export interface SentDeckRow {
  id: string;
  /** The connection that sent it, as the server lists it. */
  connection: Connection | null;
  sent: number;
  /** When the server deletes it unless the student takes it before. */
  expires: number;
  /** Opened on this device; `broken` when it didn't open; null before it was fetched, or while the server can't be reached. */
  opened: SentDeckContent | "broken" | null;
}

/** What the deck holds, exactly as the assistant was told: Übernehmen makes it a new deck. */
export interface SentDeckContent {
  title: string;
  /** The module the assistant named, whether or not the student has it. */
  module: ModuleCode | null;
  notes: readonly DeckNote[];
  cards: number;
  /** Lines of the assistant's text read into a card with a remark (1-based). */
  lines: readonly { line: number; code: KeptLineCode }[];
}

export interface ConnectorActions {
  /** The consent sheet's "Zustimmen und verbinden", and "Weiteren Assistenten verbinden": a code to type in the assistant. */
  connectAssistant(): Promise<CodeOutcome>;
  /** A code that ran out, replaced. */
  newPairingCode(): Promise<CodeOutcome>;
  /** The sign-in the connector's page opened the app for (`/ki-bestaetigen`): what asks, or why it can't be answered here. */
  readApproval(token: string): Promise<ApprovalLook>;
  /** Ja or Nein to that sign-in, for this device's link. */
  answerApproval(token: string, yes: boolean): Promise<ApprovalAnswered>;
  /** The connections as the server has them now (the last ones heard, offline). */
  refreshConnections(): Promise<readonly Connection[]>;
  /** "Ja, das war ich", or an ended connection seen. */
  confirmConnection(id: string): Promise<void>;
  /** Trennen; false when the server couldn't be told (offline). A deck this connection sent goes with it. */
  endConnection(id: string): Promise<boolean>;
  /** Alle trennen und löschen; "pending" when the server couldn't be reached yet. */
  disconnectAll(): Promise<"deleted" | "pending">;
  /** Karteikarten got focus or the deck's sheet opened: asks the server when its last word is 5 minutes old, opens what came. */
  checkSentDecks(): Promise<void>;
  /** "Übernehmen": a new deck (with `moduleCode`, the deck's own, when the student has it); null when there is nothing to take. */
  takeSentDeck(id: string, moduleCode: ModuleCode | null): Promise<DeckId | null>;
  /** "Verwerfen": the deck is deleted without a trace in the app. */
  discardSentDeck(id: string): Promise<void>;
  /** The one-time notice of what an assistant can now send was read. */
  consentNoticeSeen(): Promise<void>;
  /** Heute's card asking to link an assistant was put away (Später, or the linking opened from it): it comes back in 14 days. */
  putAwayAssistantReminder(): Promise<void>;
  /** Where the setup guide stands now; null: finished or put away. */
  keepAssistantSetup(setup: AssistantSetup | null): Promise<void>;
  /** The Lernplan's setup went to an assistant; null: the student finished it. */
  keepPlanHandoff(handoff: PlanHandoff | null): Promise<void>;
}
