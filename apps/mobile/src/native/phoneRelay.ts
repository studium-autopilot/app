/**
 * Our sync relay on a phone or tablet (docs/relay.md): the relay's two deps for the store over the device's one Keychain store and
 * clock, HTTP and the live line to the relay's one address. Nothing goes before the student agreed to the consent on this device:
 * the relay's own switch (`services/relay/setup.ts`) gates every request.
 */
import type { Clock } from "@studium-autopilot/core";
import type { CreationProof } from "@studium-autopilot/relay";
import { fetch } from "expo/fetch";
import { relayDeps } from "../services/relay/deps";
import { storeFailureName } from "../services/relay/keeper";
import { RELAY_ORIGIN } from "../services/relay/relayBackend";
import type { SecretStore } from "./credentials";
import { relayHttp } from "./relayHttp";
import { nativeRelayDial } from "./relayLive";
import { relayPlatform } from "./sealing";

/** `creation`: how this device proves it may start a space, App Attest on iPhone and iPad, its key attestation on Android. */
export function phoneRelay({
  secrets,
  clock,
  creation,
}: {
  secrets: SecretStore;
  clock: Clock;
  creation: CreationProof;
}): ReturnType<typeof relayDeps> {
  return relayDeps({
    // As `connectorHttp`'s: expo/fetch types the init by its own lib.
    http: relayHttp(RELAY_ORIGIN, (url, init) =>
      fetch(url, { ...init, headers: { ...init.headers }, body: init.body as BodyInit }),
    ),
    dial: nativeRelayDial,
    platform: relayPlatform,
    creation,
    secrets,
    clock,
    onError: (error) =>
      console.error("Studium Autopilot: the relay's secret could not be kept:", storeFailureName(error)),
    log: (line) => console.info(`Studium Autopilot: ${line}`),
  });
}
