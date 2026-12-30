/**
 * Loading every table into memory (app start), and the way back to the first start (leaving demo mode): all data tables
 * emptied, device values except appearance and colour set reset under a new device id, Keychain entries and downloaded files
 * deleted.
 */
import { catalogOf } from "@studium-autopilot/core";
import { INITIAL_LOGIN_STATE } from "@studium-autopilot/uni";
import { loadDeviceValues, resetDeviceValues } from "../data/deviceRepo";
import { loadLearning } from "../data/learningRepo";
import { dataTables } from "../data/migrations";
import { loadReference } from "../data/referenceRepo";
import { loadUserState } from "../data/userRepo";
import { removeDownloads, TEMP_DIR } from "@studium-autopilot/uni";
import { NEVER_READ } from "./feedsRead";
import { refreshDocumentsView } from "./documents";
import { openStorage } from "./documentStorage";
import { forgetMensaLoads } from "./mensa";
import { mirrorKeychain } from "./mirror/keychain";
import { stopMirrorPush } from "./mirror/push";
import { notionKeychain } from "./notion/keychain";
import { withoutNotion } from "./notion/sync";
import { resetTransport, type Runtime } from "./runtime";
import { newDeviceId } from "./sync/deviceId";

/** Reads the tables again into the runtime (after a bulk write such as entering or leaving demo mode). */
export async function reloadAll(rt: Runtime): Promise<void> {
  rt.device = await loadDeviceValues(rt.db, () => rt.device.deviceId);
  rt.user = await loadUserState(rt.db);
  rt.catalog = catalogOf(rt.user.profile);
  rt.reference = await loadReference(rt.db);
  rt.learning = await loadLearning(rt.db, rt.device.deviceId);
  // What this run held in memory of the data before: the decks an assistant sent, the done marks, the ILIAS groups.
  rt.connector.sentDecks = new Map();
  rt.connector.doneAt = new Map();
  rt.docs.iliasGroups = [];
  rt.docs.iliasMemberships = [];
  // An open learning session plans again from the new cards.
  for (const session of rt.sync.learningSessions) void session.refresh().catch(() => undefined);
  await openStorage(rt);
  await refreshDocumentsView(rt);
}

/**
 * Deletes the downloaded documents and any download in flight; what the student put into the folder or edited stays. With
 * `keepInICloud` (signing out) files in iCloud Drive stay too: deleting them there would take them off the student's other
 * devices, and a later sign-in takes them over without a second copy.
 */
export async function removeDocumentFiles(rt: Runtime, keepInICloud = false): Promise<void> {
  if (!keepInICloud || rt.device.documentStorage.active !== "icloud")
    await removeDownloads(rt.docs.store, rt.deps.files);
  await rt.docs.indexing;
  await rt.docs.search.clear();
  await rt.docs.store.clear();
  await rt.deps.files.removeTree(TEMP_DIR);
}

export function wipeAll(rt: Runtime): Promise<void> {
  // An access Notion is still sending belongs to nobody here any more.
  rt.notion.signIn++;
  return withoutNotion(rt, () => wipe(rt));
}

async function wipe(rt: Runtime): Promise<void> {
  forgetMensaLoads(rt);
  // A push reads the rows and files this empties.
  await stopMirrorPush(rt);
  // The files first, while the rows still say which are downloads: a kill after the rows went would leave them looking like the
  // student's own.
  await removeDocumentFiles(rt);
  // A new device id: this device's folders hold what the emptied database held, read back as another device's, never written over
  // by a listing that is behind.
  const id = newDeviceId(rt);
  await rt.db.transaction(async (tx) => {
    for (const table of await dataTables(tx)) await tx.run(`DELETE FROM "${table}"`);
    await resetDeviceValues(tx, id);
  });
  rt.stamper.rename(id);
  await rt.credentials.clear();
  // The mirror's settings went with the device values; its password goes too.
  await mirrorKeychain(rt.deps.secrets).forget();
  await notionKeychain(rt.deps.secrets).forget();
  resetTransport(rt);
  rt.uni.login = { userName: null, stored: false, checking: false };
  rt.docs.downloading = new Set();
  rt.uni.refresh = {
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
    lastSuccessAt: null,
    feedsReadAt: NEVER_READ,
    problem: null,
    closed: null,
  };
  await reloadAll(rt);
  rt.device = { ...rt.device, loginState: INITIAL_LOGIN_STATE };
}
