/**
 * The relay's live channel over React Native's own WebSocket (iOS and Android alike, in every binary), TLS with the system's
 * certificate check. Its third argument carries the upgrade's headers. Both platforms add an `Origin`, which the relay takes on this
 * route alone, and would add stored cookies of the relay's host: there are none, as no request of the app to it keeps any
 * (`relayHttp.ts`). iOS follows no redirect; Android's OkHttp drops `Authorization` when one leads to another host.
 */
import { relayLiveDial, type LiveDial, type PlatformSocket } from "@studium-autopilot/bridge/relay";
import { RELAY_ORIGIN } from "../services/relay/relayBackend";

type NativeSocket = new (
  url: string,
  protocols: undefined,
  options: { headers: Readonly<Record<string, string>> },
) => PlatformSocket;

export const nativeRelayDial: LiveDial = relayLiveDial(
  RELAY_ORIGIN,
  (url, headers) => new (WebSocket as unknown as NativeSocket)(url, undefined, { headers }),
);
