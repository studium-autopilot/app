/**
 * Android debug builds only (`EXPO_PUBLIC_SA_DEBUG=1`): our sync relay wired as a device wires it, so the acceptance run can sync
 * two emulators through a local copy of the production relay (docs/relay.md). No release build or update carries it:
 * `expoDeps.ts` requires this file only behind the debug switch and `Platform.OS`, which Metro folds away, and
 * `scripts/release-bundle.mjs` fails a bundle that holds `MARKER`. The relay's own switch still gates every request: nothing goes
 * before the student agreed to the consent on the device.
 */
import type { Clock } from "@studium-autopilot/core";
import { fetch } from "expo/fetch";
import { androidKeyProof } from "../native/androidKeyProof";
import type { SecretStore } from "../native/credentials";
import { nativeKeyAttest } from "../native/keyAttest.android";
import { relayHttp } from "../native/relayHttp";
import { nativeRelayDial } from "../native/relayLive";
import { relayPlatform } from "../native/sealing";
import { relayDeps } from "../services/relay/deps";
import { storeFailureName } from "../services/relay/keeper";
import { RELAY_ORIGIN } from "../services/relay/relayBackend";

/** The log lines' prefix, and the string `scripts/release-bundle.mjs` looks for in a release bundle. */
const MARKER = "sa-emulator-relay";

/** The relay's two deps for the store, over the device's one Keychain store and clock. */
export function emulatorRelay({
  secrets,
  clock,
}: {
  secrets: SecretStore;
  clock: Clock;
}): ReturnType<typeof relayDeps> {
  return relayDeps({
    // As `connectorHttp`'s: expo/fetch types the init by its own lib.
    http: relayHttp(RELAY_ORIGIN, (url, init) =>
      fetch(url, { ...init, headers: { ...init.headers }, body: init.body as BodyInit }),
    ),
    dial: nativeRelayDial,
    platform: relayPlatform,
    // Android's gate: its key attestation, `open` where the server refuses it (an emulator's software root).
    creation: androidKeyProof(relayPlatform, nativeKeyAttest()),
    secrets,
    clock,
    onError: (error) => console.error(`${MARKER}: the relay's secret could not be kept:`, storeFailureName(error)),
    log: (line) => console.info(`${MARKER}: ${line}`),
  });
}
