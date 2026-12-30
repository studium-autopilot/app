/** The connector's part of the snapshot (`state/connector.ts`); `snapshot.ts` memoises it on its inputs. */
import { DEFAULT_MAX_CONNECTIONS } from "@studium-autopilot/connector/client";
import type { ConnectorValues } from "../../data/deviceRepo";
import { reminderOffered } from "../../state/assistantReminder";
import type { AssistantSetup } from "../../state/assistantSetup";
import type { PlanHandoff } from "../../state/planHandoff";
import type { ConnectorSnapshot } from "../../state/connector";
import { sentDeckRows } from "./deckView";
import type { HeldDeck } from "./decks";
import {
  ARRIVING_DECKS_CONSENT_VERSION,
  CARDS_CONSENT_VERSION,
  CONNECTOR_ORIGIN,
  CONSENT_VERSION,
  TEXT_CONSENT_VERSION,
} from "./deps";

/** Before the runtime is ready. */
export const NO_LINK: ConnectorSnapshot = {
  available: false,
  linked: false,
  url: `${CONNECTOR_ORIGIN}/mcp`,
  connections: [],
  maxConnections: DEFAULT_MAX_CONNECTIONS,
  contactAt: null,
  uploadAt: null,
  deletedAfter: null,
  problem: null,
  deleting: false,
  decks: [],
  consentNotice: null,
  text: null,
  cards: null,
  reminder: null,
  setup: null,
  handoff: null,
};

/**
 * `reminderAt`: the device value `assistantReminder`; `demoShows`: the web harness's `saReminder`, which lets the demo show Heute's
 * card (`state/assistantReminder.ts`); `documents`: ILIAS's documents are there, which the card is about.
 */
export function connectorView(
  values: ConnectorValues,
  linked: boolean,
  available: boolean,
  origin: string,
  held: ReadonlyMap<string, HeldDeck>,
  reminderAt: number | null,
  demo: boolean,
  demoShows: boolean,
  documents: boolean,
  setup: AssistantSetup | null,
  handoff: PlanHandoff | null,
): ConnectorSnapshot {
  return {
    available,
    linked,
    url: `${origin}/mcp`,
    connections: linked ? values.connections : [],
    maxConnections: values.maxConnections,
    contactAt: values.contactAt,
    uploadAt: values.uploadAt,
    deletedAfter: linked ? values.deletedAfter : null,
    problem: values.problem,
    deleting: values.deleting,
    // From consent 4 a deck comes in on its own (`deckArrivals.ts`): no row waits for Übernehmen.
    decks: linked && (values.consentVersion ?? 0) < ARRIVING_DECKS_CONSENT_VERSION ? sentDeckRows(values, held) : [],
    consentNotice:
      linked && values.consentVersion !== null && values.consentVersion < CONSENT_VERSION
        ? values.consentVersion
        : null,
    text:
      linked && (values.consentVersion ?? 0) >= TEXT_CONSENT_VERSION
        ? { at: values.text.at, documents: values.text.documents, left: values.text.left, problem: values.text.problem }
        : null,
    cards:
      linked && (values.consentVersion ?? 0) >= CARDS_CONSENT_VERSION
        ? {
            at: values.cards.at,
            decks: values.cards.decks,
            left: values.cards.left,
            problem: values.cards.problem,
          }
        : null,
    reminder: reminderOffered({ available, linked, deleting: values.deleting, demo, demoShows, documents })
      ? { putAwayAt: reminderAt }
      : null,
    setup: linked ? setup : null,
    handoff: linked ? handoff : null,
  };
}
