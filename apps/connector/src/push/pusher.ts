/**
 * The connector's `FilePusher` from the Worker's secrets (docs/connector.md › Files › Push): APNs for an iPhone's address, FCM for
 * an Android's. A service whose secrets are missing or don't import pushes nothing (`off`) and raises its alert, `apns_unset` or
 * `fcm_unset`, so the call answers at once that the phone can't be woken and Philip learns why. Built once per isolate; the keys
 * are imported at the first push that needs them.
 */
import type { Alert, FilePusher } from "@studium-autopilot/connector";
import { apnsConfig, apnsSender, type ApnsEnv } from "./apns";
import { fcmConfig, fcmSender } from "./fcm";
import { pushFetch } from "./pushFetch";

/** The push senders' Worker secrets; any missing or malformed, that service pushes nothing. */
export interface PushEnv extends ApnsEnv {
  /** The Firebase project's service account key file (JSON), for FCM's HTTP v1 API. */
  FCM_SERVICE_ACCOUNT?: string;
}

export interface PushDeps {
  fetch: typeof fetch;
  now: () => number;
  alert: (alert: Alert) => void;
}

export function filePusher(env: PushEnv, deps: PushDeps): FilePusher {
  const fetcher = pushFetch(deps.fetch);
  let apns: Promise<ReturnType<typeof apnsSender> | null> | null = null;
  let fcm: Promise<ReturnType<typeof fcmSender> | null> | null = null;
  return {
    async push(target, wake) {
      if (target.kind === "apns") {
        apns ??= apnsConfig(env).then((config) => (config === null ? null : apnsSender(config, fetcher, deps.now)));
        const send = await apns;
        if (send === null) return (deps.alert({ alert: "apns_unset" }), "off");
        return send(target, wake);
      }
      fcm ??= fcmConfig(env).then((config) => (config === null ? null : fcmSender(config, fetcher, deps.now)));
      const send = await fcm;
      if (send === null) return (deps.alert({ alert: "fcm_unset" }), "off");
      return send(target, wake);
    },
  };
}
