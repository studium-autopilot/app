/**
 * The space's members as a device shows them (docs/relay.md › Routes): the listing's devices with their labels opened, asked with
 * `If-None-Match` and the number of the list this device holds, so a code screen asking every few seconds reads two rows on the
 * server per ask. Any member removes any device, its own included (switching off), and deletes the whole space; the last device's
 * removal deletes the space too.
 */
import { compareText } from "@studium-autopilot/core";
import { deriveSpaceKeys } from "../keys";
import { openLabel } from "../labels";
import { isRelayId } from "../parts";
import { failureOf } from "./answers";
import {
  asMember,
  bodyOf,
  failed,
  type ClientDeps,
  type RelayCredential,
  type SetupFailed,
  type SpaceSecret,
} from "./http";

export interface Member {
  slot: string;
  /** The device's own word ("iPhone", "Windows-PC"); null before it sent one, or when it doesn't open. */
  label: string | null;
  /** The Berlin day the server last saw it (`YYYY-MM-DD`). */
  seen: string;
  /** This device. */
  self: boolean;
}

/** `members`: this device first, then the others by label (unlabelled last), then by slot, so a list keeps its order. */
export type Members = { kind: "members"; seq: number; members: Member[] } | { kind: "unchanged" } | SetupFailed;

const order = (a: Member, b: Member): number =>
  Number(b.self) - Number(a.self) ||
  Number(a.label === null) - Number(b.label === null) ||
  compareText(a.label ?? "", b.label ?? "") ||
  (a.slot < b.slot ? -1 : a.slot > b.slot ? 1 : 0);

type Listed = { slot: string; label: string | null; seen: string };

const isListed = (value: unknown): value is Listed => {
  const device = value as Partial<Listed> | null;
  return (
    typeof device === "object" &&
    device !== null &&
    typeof device.slot === "string" &&
    isRelayId(device.slot) &&
    typeof device.seen === "string" &&
    (device.label === null || typeof device.label === "string")
  );
};

/** The members; `since` the number of the list held (null: a full one). */
export async function listMembers(deps: ClientDeps, member: SpaceSecret, since: number | null): Promise<Members> {
  const keys = await deriveSpaceKeys(deps.platform, member.key);
  if (keys.kind !== "ok") return failed("broken");
  const answer = await asMember(deps, member, {
    method: "GET",
    path: "files",
    headers: since === null ? {} : { "if-none-match": `"${since}"` },
  });
  if (!answer) return failed("offline");
  if (answer.status === 304 && since !== null) return { kind: "unchanged" };
  if (answer.status !== 200) return failureOf(deps.platform, answer);
  const body = bodyOf(deps.platform, answer);
  const seq = body?.list_seq;
  if (!body || !Number.isSafeInteger(seq) || !Array.isArray(body.devices) || !body.devices.every(isListed))
    return failed("broken", answer);
  const members = await Promise.all(
    (body.devices as Listed[]).map(async (device): Promise<Member> => {
      const opened =
        device.label === null
          ? null
          : await openLabel(deps.platform, keys.keys, { space: member.space, slot: device.slot }, device.label);
      return {
        slot: device.slot,
        label: opened?.kind === "ok" ? opened.label : null,
        seen: device.seen,
        self: device.slot === member.slot,
      };
    }),
  );
  return { kind: "members", seq: seq as number, members: members.sort(order) };
}

export type Done = { kind: "done" } | SetupFailed;

/** Removes the device in `slot`: its credential ends at once. Gone already (404 `no_device`) counts as done. */
export async function removeMember(deps: ClientDeps, member: RelayCredential, slot: string): Promise<Done> {
  if (!isRelayId(slot)) return failed("broken");
  const answer = await asMember(deps, member, { method: "DELETE", path: `devices/${slot}` });
  if (!answer) return failed("offline");
  if (answer.status === 204 || (answer.status === 404 && bodyOf(deps.platform, answer)?.error === "no_device"))
    return { kind: "done" };
  return failureOf(deps.platform, answer);
}

/** Deletes the space: every file and every member's credential on the server. */
export async function deleteSpace(deps: ClientDeps, member: RelayCredential): Promise<Done> {
  const answer = await asMember(deps, member, { method: "DELETE", path: "space" });
  if (!answer) return failed("offline");
  return answer.status === 204 ? { kind: "done" } : failureOf(deps.platform, answer);
}
