/**
 * What the AI connector needs from the platform (`AppStoreDeps.connector`): the server's address, HTTP to it, App Attest, sealing,
 * opening a sent deck and SHA-256. The device passes expo/fetch, the native module and expo-crypto (`native/expoDeps.ts`); the web harness a
 * connector of its own in memory (`native/webConnector.ts`); tests the real connector in process.
 */
import type { AppHttp, OpenPlatform, SealPlatform } from "@studium-autopilot/connector/client";
import type { CreationProof } from "@studium-autopilot/relay";
import type { AppAttest } from "../../native/appAttest";

export interface ConnectorDeps {
  /** `https://mcp.studium-autopilot.de`, without a trailing slash. */
  origin: string;
  http: AppHttp;
  /** App Attest: how an iPhone or iPad proves a new link. */
  attest: AppAttest;
  /**
   * A device that proves a new link through gates in order instead (Android: `android-key`, then `open`; `services/connector/
   * linkGates.ts`), the same `CreationProof` it starts a relay space with. Unset on iPhone and iPad, which link through `attest`.
   */
  proof?: CreationProof;
  seal: SealPlatform;
  open: OpenPlatform;
  sha256(bytes: Uint8Array): Promise<Uint8Array>;
}

/** Whether this device can make a link: through its gates (Android), else through App Attest (iPhone, iPad). */
export const canLink = (deps: ConnectorDeps): boolean =>
  deps.proof ? deps.proof.creation().kind === "gate" : deps.attest.supported();

/** The connector's only address (docs/connector.md). */
export const CONNECTOR_ORIGIN = "https://mcp.studium-autopilot.de";

/** How long the server keeps a link that hears nothing from the app (`UNSEEN_DAYS` in packages/connector). */
export const KEPT_WITHOUT_CONTACT_MS = 30 * 86_400_000;

/**
 * The consent's version (`screens/settings/consentText.ts`): 2 since it says what an assistant can send (decks, 23.11.2026), 3
 * since it says what an assistant can change in the Lernplan (ticks and the share, 24.11.2026). A link agreed to under an older one
 * gets a one-time notice of what is new; raise it with a part such a student must be told of. 4 since the app adds a sent deck on
 * its own instead of asking for Übernehmen (Philip, 25.11.2026). 5 since it names the documents' text (Philip, 28.11.2026). 6 since
 * an assistant can delete decks. 7 since it names what the snapshot always carried without words (the Zielnote, a module's attempt,
 * planned semester and area, the Variante, today's study time, dates ticked off), so nothing waits for that notice (Philip,
 * 24.12.2026). 8 since an assistant reads the cards themselves and can add, rewrite and delete single ones (Philip, 28.12.2026).
 * 9 since it can give a module without chapters its list, so that it can set up the Lernplan with the student (Philip, 29.12.2026).
 * It stays on the device: the server hears only what the app announces (`clientOf`), each from its own version below.
 */
export const CONSENT_VERSION = 9;

/**
 * The consent's version since it says what an assistant can send: from it on the app announces that it shows sent decks, and only
 * then does the server offer the link's assistants `send_flashcards` (docs/connector.md).
 */
export const DECKS_CONSENT_VERSION = 2;

/**
 * The consent's version since it says what an assistant can change in the Lernplan: from it on the snapshot carries the plan's
 * chapter rows and settings, and the app announces that it applies plan changes, so the server offers `update_study_plan`.
 */
export const PLAN_CONSENT_VERSION = 3;

/**
 * The consent's version since it says that the app adds a sent deck on its own, from a confirmed connection, with Rückgängig:
 * below it a deck still waits for Übernehmen (`services/connector/deckArrivals.ts`).
 */
export const ARRIVING_DECKS_CONSENT_VERSION = 4;

/**
 * The consent's version since it names the documents' text (`services/connector/documentText.ts`): from it on the app sends the
 * text pack, and the server offers `search_documents` and `read_document` once one is stored.
 */
export const TEXT_CONSENT_VERSION = 5;

/**
 * The consent's version since it says that an assistant can delete decks, which the app does on its own from a confirmed
 * connection, with Rückgängig: from it on the snapshot carries each deck's id and the app announces that its plan changes may
 * delete decks (`DECK_DELETES_HEADER`), so the server offers `delete_flashcards`.
 */
export const DECK_DELETE_CONSENT_VERSION = 6;

/**
 * The consent's version since it says that an assistant reads every card with how well it sits, and can add, rewrite and delete
 * single cards, which the app applies on its own from a confirmed connection, with Rückgängig: from it on the app uploads the cards
 * (`services/connector/cardPack.ts`), the snapshot carries the streak and the days ahead, and the app announces both
 * (`CARDS_HEADER`), so the server offers `flashcards` and `update_flashcards`.
 */
export const CARDS_CONSENT_VERSION = 8;

/**
 * The consent's version since it says that an assistant can make the chapter list of a module that has none, which the app adds on
 * its own from a confirmed connection, with Rückgängig: from it on the snapshot names those modules (`AgentPlan.without`), which is
 * how the server knows that this app takes one, so `add_chapter_list` queues it.
 */
export const CHAPTER_LISTS_CONSENT_VERSION = 9;
