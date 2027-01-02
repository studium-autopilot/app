/**
 * The AI connector's part of the store (`state/connector.ts`, `services/connector/`, `services/sentDecks.ts`): its actions, which
 * `createAppStore` spreads into its own, and the work the store starts itself. The snapshot and the cards' states the connector
 * uploads are those the screens show (`Shown`).
 */
import { dismissAssistantChanges, undoAssistantChanges } from "../services/assistantChanges";
import { answerApproval, readApproval } from "../services/connector/approval";
import { arriveDecks, dismissDeckArrivals, undoDeckArrivals } from "../services/connector/deckArrivals";
import { checkDecks } from "../services/connector/decks";
import { CONSENT_VERSION } from "../services/connector/deps";
import * as connector from "../services/connector/link";
import { setConnector } from "../services/connector/common";
import { discardSentDeck, takeSentDeck } from "../services/sentDecks";
import { applyPlanChanges, checkPlanChanges } from "../services/connector/planChanges";
import { sendCardPack, type StatesOf } from "../services/connector/cardPack";
import { sendDocumentText } from "../services/connector/documentText";
import { sendSnapshot, sendWhenSpaced } from "../services/connector/send";
import { setDevice, type Runtime } from "../services/runtime";
import type { SnapshotBuilder } from "../services/snapshot";
import type { AssistantChangeActions } from "./assistantChanges";
import type { ConnectorActions } from "./connector";
import type { DeckArrivalActions } from "./deckArrivals";
import type { Act } from "./learningActions";

type Shown = Pick<SnapshotBuilder, "snapshot" | "cards">;

const statesIn =
  (shown: Shown): StatesOf =>
  (r) =>
    shown.cards(r).states;

/**
 * After a listing was heard: the decks it named come in on their own (consent 4, `deckArrivals.ts`; they go up with the next
 * upload `contactPlan.ts` allows), the Lernplan changes it named are applied, and a change applied goes up at once instead of after 30
 * minutes (`contactPlan.ts`), so the assistant sees it soon; inside the server's minute after the last upload, as soon as that
 * minute is over (`sendWhenSpaced`), then the screens hear of it.
 */
const afterListing = (shown: Shown) => {
  const statesOf = statesIn(shown);
  const follow = async (r: Runtime, applied?: boolean): Promise<void> => {
    await arriveDecks(r);
    if (!(applied ?? (await applyPlanChanges(r))) || !r.connector.linked) return;
    await sendSnapshot(r, shown.snapshot(r));
    await sendCardPack(r, statesOf);
    sendWhenSpaced(r, async (later) => {
      await sendSnapshot(later, shown.snapshot(later));
      await sendCardPack(later, statesOf);
      await follow(later);
      later.changed();
    });
  };
  return follow;
};

/**
 * The connector's work the store starts itself: an upload after a refresh or when the app leaves, and the foreground's check-in,
 * each followed by the plan changes its listing named (the background task waits for them too). What the server said reaches the
 * screens; a failure is only reported. Only a linked device builds the snapshot for it, so a refresh without an assistant costs
 * nothing more.
 */
export function connectorWork(emit: () => void, report: (error: unknown) => void, shown: Shown) {
  const after = (work: Promise<unknown>) => work.then(emit).catch(report);
  const statesOf = statesIn(shown);
  const follow = afterListing(shown);
  return {
    upload: (r: Runtime) =>
      r.connector.linked
        ? after(
            sendSnapshot(r, shown.snapshot(r))
              .then(() => follow(r))
              .then(() => sendCardPack(r, statesOf)),
          )
        : Promise.resolve(),
    // The documents' text goes at the check-in and once the search index took new downloads (`documentText.ts`).
    checkIn: (r: Runtime) =>
      after(
        connector
          .checkIn(r)
          .then(() => follow(r))
          .then(() => sendCardPack(r, statesOf))
          .then(() => sendDocumentText(r)),
      ),
    text: (r: Runtime) => (r.connector.linked ? sendDocumentText(r) : Promise.resolve()),
  };
}

export function connectorActions(
  act: Act,
  shown: Shown,
): ConnectorActions & AssistantChangeActions & DeckArrivalActions {
  const statesOf = statesIn(shown);
  const follow = afterListing(shown);
  /** An action that hears a listing, then applies what it named. */
  const listening = <A extends unknown[], R>(work: (r: Runtime, ...args: A) => Promise<R>) =>
    act(async (r: Runtime, ...args: A) => {
      const result = await work(r, ...args);
      await follow(r);
      return result;
    });
  return {
    connectAssistant: act(async (r) => {
      const outcome = await connector.connectAssistant(r, shown.snapshot(r));
      // The code shows at once; the cards and the documents' text follow on their own.
      void sendCardPack(r, statesOf).then(() => sendDocumentText(r));
      return outcome;
    }),
    newPairingCode: act((r) => connector.newPairingCode(r)),
    readApproval: act((r, token) => readApproval(r, token)),
    answerApproval: act((r, token, yes) => answerApproval(r, token, yes)),
    refreshConnections: listening((r) => connector.refreshConnections(r)),
    confirmConnection: listening((r, id) => connector.confirmConnection(r, id)),
    endConnection: listening((r, id) => connector.endConnection(r, id)),
    disconnectAll: act((r) => connector.disconnectAll(r)),
    checkSentDecks: listening((r) => checkDecks(r)),
    takeSentDeck: act((r, id, moduleCode) => takeSentDeck(r, id, moduleCode)),
    discardSentDeck: act((r, id) => discardSentDeck(r, id)),
    // The student has now seen what an assistant can send and change: the server hears it at once, not with the next upload.
    consentNoticeSeen: listening(async (r) => {
      await setConnector(r, { consentVersion: CONSENT_VERSION });
      if (r.connector.linked) await connector.refreshConnections(r);
      void sendCardPack(r, statesOf).then(() => sendDocumentText(r));
    }),
    checkPlanChanges: act(async (r) => follow(r, await checkPlanChanges(r))),
    undoAssistantChanges: act((r) => undoAssistantChanges(r)),
    dismissAssistantChanges: act((r) => dismissAssistantChanges(r)),
    putAwayAssistantReminder: act((r) => setDevice(r, "assistantReminder", r.deps.clock.now())),
    keepAssistantSetup: act((r, setup) => setDevice(r, "assistantSetup", setup)),
    keepPlanHandoff: act((r, handoff) => setDevice(r, "planHandoff", handoff)),
    undoDeckArrivals: act((r, shown, agreed) => undoDeckArrivals(r, shown, agreed)),
    dismissDeckArrivals: act((r, shown) => dismissDeckArrivals(r, shown)),
  };
}
