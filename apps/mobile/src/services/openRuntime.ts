/**
 * Opening the store's data at launch: the database opened and migrated, every table loaded into memory, and a login an earlier
 * install left in the Keychain cleared before anything reads it. `createAppStore` takes the runtime from here, then puts right
 * what the launch finds (the documents' folder, interrupted downloads, cached attachments).
 */
import { createPlacing, createRunQueue } from "@studium-autopilot/uni";
import { catalogOf, type SemesterCalendar } from "@studium-autopilot/core";
import { loadDeviceValues, saveDeviceValue } from "../data/deviceRepo";
import { openDocumentStore } from "../data/documentRepo";
import { settleOlderFirstStart } from "../data/profileRow";
import { loadLearning } from "../data/learningRepo";
import { migrate } from "../data/migrations";
import { loadReference } from "../data/referenceRepo";
import { openSearchIndex } from "../data/searchIndex";
import { createStamper, lastStamp } from "../data/stamp";
import { loadUserState } from "../data/userRepo";
import { createCredentials } from "../native/credentials";
import { feedsReadBefore } from "./feedsRead";
import { connectorKeychain } from "./connector/keychain";
import { mirrorKeychain } from "./mirror/keychain";
import { relayKeychain } from "./relay/keychain";
import { EMPTY_DOCUMENTS } from "./documents";
import { openAnswers } from "./notificationAnswer";
import { randomId } from "./randomId";
import { forgetUniSessions } from "./uniAccess";
import type { AppStoreDeps, Runtime } from "./runtime";

/**
 * iOS keeps Keychain entries when the app is deleted: what an earlier install left goes with the rest of its data. Each part is
 * tried whatever became of the others; one that fails ends the start, and the next start tries them all again (`earlierSecrets`).
 */
async function forgetEarlierInstall(deps: AppStoreDeps): Promise<void> {
  const parts = await Promise.allSettled([
    createCredentials(deps.secrets).clear(),
    forgetUniSessions(deps.transport),
    forgetEarlierLink(deps),
    // The mirror's settings went with the database; its password goes too.
    mirrorKeychain(deps.secrets).forget(),
    // A relay space is never taken over silently (that would skip its consent): its key goes, and its device is deleted on the
    // server at the next launch or foreground outside the demo (`SyncBackend.cleanUp`).
    relayKeychain(deps.secrets).markForDeletion(),
  ]);
  for (const part of parts) if (part.status === "rejected") throw part.reason;
}

/** The connector link is deleted on the server at the next chance (`retryDeletion`). */
async function forgetEarlierLink(deps: AppStoreDeps): Promise<void> {
  const keychain = connectorKeychain(deps.secrets);
  const left = await keychain.link();
  if (left) await keychain.markForDeletion(left);
}

/**
 * `changed` rebuilds the snapshot and tells the screens (`Runtime.changed`); `wrote` hears every synced write (a stamp of the
 * device's clock), after which sync writes this device's files.
 */
export async function openRuntime(
  deps: AppStoreDeps,
  published: SemesterCalendar,
  changed: () => void,
  wrote: () => void = () => undefined,
): Promise<Runtime> {
  const db = await deps.openDb();
  await migrate(db);
  const device = await loadDeviceValues(db, () => `d${randomId(deps.random, 12)}`);
  const credentials = createCredentials(deps.secrets);
  if (device.earlierSecrets) {
    await forgetEarlierInstall(deps);
    await saveDeviceValue(db, "earlierSecrets", false);
    device.earlierSecrets = false;
  }
  // Before anything asks ILIAS: the login stored would go on in another account's session.
  if (device.sessionUnclaimed) {
    await forgetUniSessions(deps.transport);
    await saveDeviceValue(db, "sessionUnclaimed", false);
    device.sessionUnclaimed = false;
  }
  // Only the user name: the password is read right before a login POST and nowhere else.
  const userName = await credentials.userName();
  await settleOlderFirstStart(db, device.deviceId);
  const user = await loadUserState(db);
  const learning = await loadLearning(db, device.deviceId);
  // One clock for rows, acknowledgments and learning events: it starts after the latest of them.
  const stamper = createStamper(
    deps.clock,
    device.deviceId,
    await lastStamp(db, device.deviceId, deps.clock.now()),
    wrote,
  );
  const feedsReadAt = device.feedsReadAt ?? feedsReadBefore(device.refreshRuns, device.lastSuccessAt);
  return {
    deps,
    catalog: catalogOf(user.profile),
    published,
    db,
    stamper,
    credentials,
    device,
    user,
    reference: await loadReference(db),
    learning,
    // Asked only once the first screen stands (`createAppStore`): iOS may leave the question open for minutes.
    notifications: device.notificationsOn ? "unknown" : "off",
    answers: openAnswers(),
    docs: {
      store: await openDocumentStore(db, stamper),
      search: await openSearchIndex(await deps.openSearchDb()),
      snapshot: EMPTY_DOCUMENTS,
      build: 0,
      viewCatalog: null,
      building: null,
      paths: new Map(),
      iliasGroups: [],
      iliasMemberships: [],
      downloading: new Set(),
      transfers: new Map(),
      placing: createPlacing(),
      opened: new Set(),
      visits: new Set(),
      syncs: createRunQueue(),
      indexing: null,
      indexTried: new Set(),
      storageSettling: null,
      containerUnchecked: false,
    },
    uni: {
      login: { userName, stored: userName !== null, checking: false },
      refresh: {
        running: false,
        step: null,
        progress: null,
        connected: false,
        downloaded: 0,
        runs: 0,
        counted: false,
        watched: false,
        silent: false,
        reading: false,
        outcome: null,
        lastSuccessAt: device.lastSuccessAt,
        feedsReadAt,
        // Null on an install from before it was kept, and after a first refresh that was cut off. Neither is at its start any more:
        // what ILIAS said in an earlier launch is known.
        documentsReadAt: device.documentsReadAt ?? feedsReadAt.ilias,
        problem: device.lastProblem,
        closed: device.lastClosed,
      },
      demoTransport: null,
      throttles: null,
      timeoutProbe: null,
      hostContact: null,
      degrees: null,
      firstReading: null,
    },
    mensa: {
      loading: new Set(),
      loads: new Map(),
    },
    mail: {
      unread: null,
      asked: false,
    },
    connector: {
      linked: (await connectorKeychain(deps.secrets).link()) !== null,
      sentDecks: new Map(),
      decksTaking: new Set(),
      listingsSent: 0,
      doneAt: new Map(),
      planApplying: null,
      decksArriving: null,
    },
    mirror: {
      pushing: null,
      abort: null,
    },
    sync: {
      running: { sync: false, relay: false },
      learningSessions: new Set(),
    },
    changed,
  };
}
