/**
 * The device's `AppStoreDeps`: expo-sqlite, the Keychain, expo/fetch, expo-file-system, expo-crypto, expo-notifications, the
 * document-files module (the student's folder: on iOS on the device or in iCloud Drive, on Android the folder the student picked;
 * PDF page text, backup exclusion, device marker; a binary without the module keeps files in memory, demo only), the widgets, the AI connector (expo/fetch to its one
 * address, App Attest or Android's key attestation, sealing), the mirror to the student's own server (expo/fetch, `mirrorHttp.ts` keeps it to that address)
 * and sync through iCloud (from runtime 6, the document-files module's sync functions; none in older binaries). The one place
 * that binds the data layer to native modules; tests use `services/testing/nodeDeps.ts`. Android binds the same way: its
 * modules' stand-ins are the `*.android.ts` twins beside each binding.
 */
import { nativeBackgroundTime } from "./backgroundTime";
import { nativeDataUse } from "./dataUse";
import { clockOn, systemClock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import Constants from "expo-constants";
import { fetch } from "expo/fetch";
import { AppState, Platform } from "react-native";
import { openExpoDb, openSearchDb } from "../data/expoDb";
import { CONNECTOR_ORIGIN } from "../services/connector/deps";
import type * as EmulatorRelay from "../debug/emulatorRelay";
import type * as WebConnector from "./webConnector";
import type { AppStoreDeps } from "../services/runtime";
import { nativeAppAttest } from "./appAttest";
import { connectorHttp } from "./connectorHttp";
import { nativeLinkProof } from "./keyAttest";
import { secureRandom, sha256 } from "./crypto";
import { deviceMarker, excludeFromBackup, iCloudDrive, pageTexts, studentFolder } from "./documentFiles";
import { iCloudSync } from "./iCloudSync";
import { nativeMailSockets } from "./mailSockets";
import { createExpoFiles } from "./expoFiles";
import { createWebFiles } from "./webFiles";
import { createExpoNotifier } from "./expoNotifier";
import { createKeychainStore } from "./expoSecrets";
import { CENTRAL_MAX_BYTES, createExpoTransport, postJson } from "./expoTransport";
import { readLaunchArgs } from "../runtime/launchArgs";
import { openPlatform, sealPlatform, sha256Bytes } from "./sealing";
import { writeWidgetSnapshot } from "./widgets";

export function createExpoDeps(): AppStoreDeps {
  // `-saDate` (screenshot builds only) moves the whole app to another day; `-saNetwork` takes the demo off campus,
  // and with it the university a first start meets is the demo's too, as in the web harness: such a build never asks the real one.
  const { date: day, network, connector: connectorStart } = readLaunchArgs();
  const clock = day ? clockOn(day) : systemClock;
  // Without the document-files module documents can't live where other apps reach them, and never only inside the app: the
  // files live in memory, and only the demo signs in (`UniLoginForm`). Android's `createExpoFiles` is `expoFiles.android.ts`.
  const files = studentFolder ? createExpoFiles({ folder: studentFolder, excludeFromBackup }) : createWebFiles(sha256);
  const live = createExpoTransport(files, clock);
  const transport = network
    ? createDemoTransport({ clock, network: () => network, writeFile: (path, bytes) => files.writeBytes(path, bytes) })
    : live;
  const utf8 = new TextDecoder();
  const linkProof = nativeLinkProof();
  const secrets = createKeychainStore();
  return {
    clock,
    openDb: () => openExpoDb(),
    openSearchDb: () => openSearchDb(excludeFromBackup),
    secrets,
    transport,
    centralGet: (url) => live.get(url, CENTRAL_MAX_BYTES),
    postJson,
    sha256,
    utf8: (bytes) => utf8.decode(bytes),
    files,
    excludeFromBackup,
    ...(deviceMarker ? { deviceMarker } : {}),
    ...(iCloudDrive ? { iCloud: iCloudDrive } : {}),
    // The sync names files relative to the container; PDFKit wants the file URI, and a file evicted from iCloud Drive its bytes.
    mailSockets: nativeMailSockets(),
    pageTexts: async (path) =>
      (await files.ensureLocal(path)) === "local" ? pageTexts(files.uri(path)) : "unavailable",
    notifier: createExpoNotifier(),
    widgets: (snapshot, learning, colourSet) => void writeWidgetSnapshot(snapshot, learning, colourSet),
    random: secureRandom,
    // "unknown" and "inactive" (a launch in progress) count as foreground; iOS reports "background" for a background launch.
    inForeground: () => AppState.currentState !== "background",
    // An iPad beside a lecture stays open for hours without ever coming to the foreground again.
    refreshWhileOpenEveryMs: 60_000,
    backgroundTime: nativeBackgroundTime(),
    dataUse: nativeDataUse,
    appVersion: Constants.expoConfig?.version ?? "0",
    connector: {
      origin: CONNECTOR_ORIGIN,
      // expo/fetch's signal is the platform's own AbortController's; it types the init by its own lib.
      http: connectorHttp(CONNECTOR_ORIGIN, (url, init) =>
        fetch(url, { ...init, headers: { ...init.headers }, body: init.body as BodyInit }),
      ),
      attest: nativeAppAttest(),
      // Android proves a link through its key attestation, then `open`; iOS has none and links through App Attest.
      ...(linkProof ? { proof: linkProof } : {}),
      seal: sealPlatform,
      open: openPlatform,
      sha256: sha256Bytes,
    },
    // iOS screenshot builds only (`-saConnector`, mac-sim-run.sh --connector): the web harness's stand-in in that state, so the
    // guide's pages after a link can be shot on a simulator, which has no App Attest. The condition folds away in every other build.
    ...(process.env.EXPO_PUBLIC_SA_DEBUG === "1" && Platform.OS === "ios" && connectorStart !== undefined
      ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- a conditional require is what keeps it out of release bundles
        standInConnector(require("./webConnector") as typeof WebConnector, clock, connectorStart)
      : {}),
    // expo/fetch holds the body in memory (its `File` body too): files go up to 50 MB.
    mirror: {
      fetch: (url, init) => fetch(url, { ...init, headers: { ...init.headers }, body: init.body as BodyInit }),
    },
    ...(iCloudSync ? { sync: iCloudSync } : {}),
    // Android debug builds only, for the acceptance run's two emulators (`debug/emulatorRelay.ts`); no build wires the relay yet.
    ...(process.env.EXPO_PUBLIC_SA_DEBUG === "1" && Platform.OS === "android"
      ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- a conditional require is what keeps it out of release bundles
        (require("../debug/emulatorRelay") as typeof EmulatorRelay).emulatorRelay({ secrets, clock })
      : {}),
    ...(network ? { demoNetwork: network } : {}),
  };
}

/**
 * The web harness's connector stand-in in a state it knows; the module comes from the caller's folded `require`. A state it doesn't
 * know stops the launch, so a misspelt `--connector` fails its shot instead of shooting the native connector unnoticed.
 */
function standInConnector(
  module: typeof WebConnector,
  clock: AppStoreDeps["clock"],
  start: string,
): Pick<AppStoreDeps, "connector"> {
  if (!module.WEB_CONNECTOR_STARTS.includes(start))
    throw new Error(`-saConnector ${start}: not a state of the stand-in (webConnector.ts)`);
  return {
    connector: module.webConnector(clock, start as WebConnector.WebConnectorStart, {
      seal: sealPlatform,
      open: openPlatform,
      sha256: sha256Bytes,
    }),
  };
}
