/**
 * Web harness only (`scripts/web-shot.mjs --relay`, query `saRelay`): a stand-in for our sync relay in the page's memory, so the
 * relay's rows in Einstellungen › Unterlagen und Daten and the sheet `/abgleich` can be shot in every state without a server or
 * App Attest. It answers the routes as the relay does (docs/relay.md › Routes) and takes any attestation. Sync never runs in demo
 * mode, so these show without the demo (web-shot's `REAL` steps). Besides the page's own space it holds another device's, an
 * iPhone with a code waiting (`WEB_RELAY_CODE`), so the sheet's code field joins it. Once the page set up a space of its own:
 * - `empty`: nothing else happens;
 * - `pad`: an iPad joins 4 s after a code is shown, as if the student had typed it there (it reads S from the page's Keychain
 *   stand-in to seal its label, as the student's iPad holds S);
 * - `offline`: the server answers nothing more;
 * - `writes-paused`, `paused`: uploads, or every request, are refused for the day (503);
 * - `full`: an iPad joined at once, and uploads find the space full (507); `lone-full`: the same with this device alone;
 * - `removed`: an iPad joined at once, and the first upload finds this device removed (401); `expired`: the same alone, as the
 *   janitor's end of a lone space;
 * - `no-key`: the Keychain item goes right after setup, as a restore leaves a device;
 * - `new-devices`: no new devices today (503 `relay_full` on creating and joining);
 * - a setup refused, each as the relay refuses it (docs/relay.md › Creating a space): `gate-off` (every gate off, 403 `gate_off`),
 *   `proof-refused`, `challenge-expired` (403) and `challenge-used` (409) for every gate, and on a device without App Attest
 *   `open-full` (the open gate's pool, 503 `open_full`) and `work` (more work asked than a phone does in time); `attest`: App
 *   Attest doesn't answer on this device;
 * - `unsupported`: no App Attest on this device, so it starts through `open` (light work), or joins with a code.
 */
import { berlinToday, type Clock } from "@studium-autopilot/core";
import { base64url, fromBase64url } from "@studium-autopilot/connector/client";
import { deriveSpaceKeys, readJoinCode, sealJoin, sealLabel, type RelayPlatform } from "@studium-autopilot/relay";
import type { AppAttest } from "./appAttest";
import type { SecretStore } from "./credentials";
import type { RelayHttp, RelayHttpAnswer } from "./relayHttp";

export const WEB_RELAY_STARTS = [
  "empty",
  "pad",
  "offline",
  "writes-paused",
  "paused",
  "full",
  "lone-full",
  "removed",
  "expired",
  "no-key",
  "new-devices",
  "gate-off",
  "proof-refused",
  "challenge-expired",
  "challenge-used",
  "open-full",
  "work",
  "attest",
  "unsupported",
] as const;
export type WebRelayStart = (typeof WEB_RELAY_STARTS)[number];

/** The other iPhone's code, which the sheet's code field takes. */
export const WEB_RELAY_CODE = "K7Q2M 9XH4T 3RW8B ZP6NA";

type Space = {
  id: string;
  seq: number;
  open?: boolean;
  devices: Map<string, { token: string; label: string | null; seen: string }>;
  files: Map<string, { name: string; version: number; body: Uint8Array }>;
  join: { lookup: string; blob: string; until: number } | null;
};

const encoder = new TextEncoder();
const answer = (status: number, body: unknown = null, headers: Record<string, string> = {}): RelayHttpAnswer => ({
  status,
  header: (name) => headers[name.toLowerCase()] ?? null,
  body: body === null ? new Uint8Array(0) : body instanceof Uint8Array ? body : encoder.encode(JSON.stringify(body)),
});
const refused = (
  status: number,
  error: string,
  extra: Record<string, unknown> = {},
  headers: Record<string, string> = {},
) => answer(status, { error, ...extra }, headers);

/** The starts whose `POST space` the relay refuses, and how. */
const SPACE_REFUSALS: Partial<Record<WebRelayStart, RelayHttpAnswer>> = {
  "new-devices": refused(503, "relay_full", { scope: "new_devices" }, { "retry-after": "3600" }),
  "open-full": refused(503, "open_full", { scope: "new_devices" }, { "retry-after": "3600" }),
  "proof-refused": refused(403, "proof_refused"),
  "challenge-expired": refused(403, "challenge_expired"),
  "challenge-used": refused(409, "challenge_used"),
};
/** The starts whose device has no App Attest, so it starts through `open` alone. */
const WITHOUT_APP_ATTEST: readonly WebRelayStart[] = ["unsupported", "open-full", "work"];

export function webRelay(
  start: WebRelayStart,
  platform: RelayPlatform,
  secrets: SecretStore,
  clock: Clock,
): { http: RelayHttp; attest: AppAttest } {
  const spaces = new Map<string, Space>();
  let ids = 0;
  const id = () => base64url(platform.crypto.randomBytes(16)) + String(ids++ % 10);
  const today = () => berlinToday(clock);
  let mine: Space | null = null;
  const later: (() => Promise<void>)[] = [];

  /** The other iPhone's space with its code waiting, sealed as a member seals it. */
  const ready = (async () => {
    const other: Space = { id: id(), seq: 1, devices: new Map(), files: new Map(), join: null };
    const slot = id();
    const key = platform.crypto.randomBytes(32);
    const keys = await deriveSpaceKeys(platform, key);
    const label = keys.kind === "ok" ? await sealLabel(platform, keys.keys, { space: other.id, slot }, "iPhone") : null;
    const code = readJoinCode(WEB_RELAY_CODE);
    if (label?.kind !== "sealed" || code.kind !== "ok") return;
    other.devices.set(slot, { token: "", label: label.sealedLabel, seen: today() });
    const join = await sealJoin(platform, code.code, {
      space: other.id,
      spaceKey: key,
      slot,
      sealedLabel: label.sealedLabel,
    });
    if (join.kind === "sealed") other.join = { lookup: join.lookup, blob: join.blob, until: Number.MAX_SAFE_INTEGER };
    spaces.set(other.id, other);
  })();

  /** A device of the student's joins `space` with the label `label`, sealed under the page's S. */
  async function addDevice(space: Space, label: string): Promise<void> {
    const item = JSON.parse((await secrets.get("relay.space")) ?? "{}") as { key?: string };
    const key = item.key ? fromBase64url(item.key) : null;
    const keys = key ? await deriveSpaceKeys(platform, key) : null;
    const slot = id();
    const sealed = keys?.kind === "ok" ? await sealLabel(platform, keys.keys, { space: space.id, slot }, label) : null;
    space.devices.set(slot, { token: "", label: sealed?.kind === "sealed" ? sealed.sealedLabel : null, seen: today() });
    space.join = null;
    space.seq++;
  }

  const member = (authorization: string | undefined) => {
    const [space = "", slot = ""] = (authorization ?? "").replace(/^Bearer /, "").split(".");
    const held = spaces.get(space);
    return held?.devices.has(slot) ? { space: held, slot } : null;
  };
  const body = (text: Uint8Array | string | undefined) =>
    JSON.parse(typeof text === "string" ? text : new TextDecoder().decode(text ?? new Uint8Array())) as Record<
      string,
      string
    >;
  const pausedFor = { "retry-after": "3600" };

  async function route(
    method: string,
    path: string,
    headers: Readonly<Record<string, string>>,
    sent: Uint8Array | string | undefined,
  ): Promise<RelayHttpAnswer | null> {
    await ready;
    if (mine && start === "offline" && path !== "label") return null;
    if (path === "challenge") {
      if (start === "gate-off") return refused(403, "gate_off");
      const kind = body(sent).kind ?? "";
      // The open gate names its work: light here, past what a phone does in time for `work`.
      const work = kind === "open" ? { work: start === "work" ? { bits: 30, parts: 16 } : { bits: 6, parts: 2 } } : {};
      return answer(200, {
        challenge: `${id()}.${kind}.${clock.now() + 300_000}.web`,
        expires_at: clock.now() + 300_000,
        ...work,
      });
    }
    if (path === "space") {
      const refusal = SPACE_REFUSALS[start];
      if (refusal) return refusal;
      // A space made through `open` is of that class, and its listing says so, as the relay's (docs/relay.md › `open`).
      const open = (body(sent).challenge ?? "").split(".")[1] === "open";
      const space: Space = { id: id(), seq: 1, open, devices: new Map(), files: new Map(), join: null };
      const slot = id();
      space.devices.set(slot, { token: body(sent).token ?? "", label: null, seen: today() });
      spaces.set(space.id, space);
      mine = space;
      if (start === "removed" || start === "full") later.push(() => addDevice(space, "iPad"));
      return answer(201, { space: space.id, slot });
    }
    if (path === "join/claim") {
      if (start === "new-devices") return refused(503, "relay_full", { scope: "new_devices" }, pausedFor);
      const lookup = body(sent).lookup;
      const space = [...spaces.values()].find(
        (one) => one.join !== null && one.join.lookup === lookup && one.join.until > clock.now(),
      );
      if (!space?.join) return refused(404, "no_join");
      const slot = id();
      const blob = space.join.blob;
      space.devices.set(slot, { token: body(sent).token ?? "", label: null, seen: today() });
      space.join = null;
      space.seq++;
      mine = space;
      return answer(201, { space: space.id, slot, blob });
    }
    const who = member(headers.authorization);
    if (!who) return refused(401, "removed");
    const { space, slot } = who;
    while (later.length) await later.shift()?.();
    if (start === "paused" && path !== "label") return refused(503, "relay_paused", {}, pausedFor);
    if (path === "label") {
      (space.devices.get(slot) as { label: string | null }).label = body(sent).label ?? null;
      space.seq++;
      if (start === "no-key") await secrets.delete("relay.space");
      return answer(204);
    }
    if (path === "join") {
      space.join = { lookup: body(sent).lookup ?? "", blob: body(sent).blob ?? "", until: clock.now() + 600_000 };
      if (start === "pad") setTimeout(() => void addDevice(space, "iPad"), 4_000);
      return answer(201, { expires_at: space.join.until });
    }
    if (path === "files" && method === "GET") {
      const etag = `"${space.seq}"`;
      if (headers["if-none-match"] === etag) return answer(304, null, { etag });
      const files = [...space.files].map(([pathId, file]) => ({
        id: pathId,
        name: file.name,
        version: file.version,
        size: file.body.length,
      }));
      const devices = [...space.devices].map(([one, device]) => ({
        slot: one,
        label: device.label,
        seen: device.seen,
      }));
      return answer(200, { list_seq: space.seq, ...(space.open ? { open: true } : {}), files, devices }, { etag });
    }
    if (path.startsWith("files/") && method === "GET") {
      const file = space.files.get(path.slice(6));
      return file ? answer(200, file.body, { etag: `"${file.version}"` }) : refused(404, "no_file");
    }
    if (path.startsWith("files/") && method === "PUT") {
      if (start === "writes-paused") return refused(503, "relay_paused", { scope: "writes" }, pausedFor);
      if (start === "full" || start === "lone-full")
        return refused(507, "space_full", { lone: start === "lone-full", max: 1_000_000 });
      if (start === "removed" || start === "expired") {
        spaces.delete(space.id);
        return refused(401, "removed");
      }
      space.seq++;
      space.files.set(path.slice(6), {
        name: headers["x-relay-name"] ?? "",
        version: space.seq,
        body: typeof sent === "string" ? encoder.encode(sent) : (sent ?? new Uint8Array()),
      });
      return answer(200, { version: space.seq, list_seq: space.seq });
    }
    if (path.startsWith("devices/") && method === "DELETE") {
      if (!space.devices.delete(path.slice(8))) return refused(404, "no_device");
      space.seq++;
      if (space.devices.size === 0) spaces.delete(space.id);
      return answer(204);
    }
    if (path === "space" && method === "DELETE") {
      spaces.delete(space.id);
      return answer(204);
    }
    return refused(404, "not_found");
  }

  return {
    http: (request) =>
      route(
        request.method,
        request.path,
        Object.fromEntries(Object.entries(request.headers).map(([name, value]) => [name.toLowerCase(), value])),
        request.body,
      ),
    attest: {
      supported: () => !WITHOUT_APP_ATTEST.includes(start),
      attest: async (hash) =>
        start === "attest"
          ? { kind: "unavailable" }
          : { kind: "ok", keyId: base64url(new Uint8Array(32)), object: base64url(hash) },
    },
  };
}
