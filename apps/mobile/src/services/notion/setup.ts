/**
 * Connecting and disconnecting Notion. The student agrees, allows the access on Notion's own page in the browser, and comes back
 * by our server's link (`packages/notion/src/broker.ts`); then the app makes the databases of the parts they picked and fills
 * them. Nothing goes anywhere before they agreed.
 */
import { base64url } from "@studium-autopilot/connector/client";
import {
  afterLink,
  CONNECT_PATH,
  EMPTY_STATE,
  readAccess,
  REVOKE_PATH,
  TOKEN_PATH,
  type NotionReturn,
  type SourceName,
} from "@studium-autopilot/notion";
import { notionBroker } from "../../native/notionHttp";
import { setDevice, setDevices, type Runtime } from "../runtime";
import { notionKeychain } from "./keychain";
import { mayUseNotion, withoutNotion } from "./sync";
import { NO_NOTION, NOTION_CONSENT_VERSION } from "./values";

/** Why connecting stopped: said no in Notion, took too long, or our server or Notion can't be reached. */
export type ConnectFailure = "denied" | "expired" | "unreachable";
/** `ignored`: the answer to a sign-in that no longer counts, as another was started or the link ended since. */
export type ConnectEnd = { kind: "connected" } | { kind: "ignored" } | { kind: "failed"; reason: ConnectFailure };

const failed = (reason: ConnectFailure) => ({ kind: "failed" as const, reason });

async function challengeOf(rt: Runtime, verifier: string): Promise<string> {
  const hex = await rt.deps.sha256(new TextEncoder().encode(verifier));
  return base64url(Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16)));
}

/** "Zustimmen und verbinden": opens Notion's page in the browser. Tapped again, it starts over. */
export async function startConnect(rt: Runtime): Promise<void> {
  const deps = rt.deps.notion;
  if (!deps || !mayUseNotion(rt)) return;
  const verifier = base64url(Uint8Array.from({ length: 32 }, () => Math.floor(rt.deps.random() * 256)));
  await notionKeychain(rt.deps.secrets).savePending(verifier);
  await deps.open(`${deps.origin}${CONNECT_PATH}?c=${await challengeOf(rt, verifier)}`);
}

/** Notion forgets an access; whether it said so. */
async function revoke(rt: Runtime, accessToken: string): Promise<boolean> {
  const deps = rt.deps.notion;
  const answer = deps ? await notionBroker(deps.origin, deps.fetch)(REVOKE_PATH, { accessToken }) : null;
  return answer?.status === 204;
}

/** The way back from the browser: the access for the ticket, if it answers the sign-in this app has under way. */
export async function finishConnect(rt: Runtime, { challenge, ticket }: NotionReturn): Promise<ConnectEnd> {
  const deps = rt.deps.notion;
  const keychain = notionKeychain(rt.deps.secrets);
  const verifier = await keychain.pending();
  if (!deps || verifier === null || challenge !== (await challengeOf(rt, verifier))) return { kind: "ignored" };
  if (ticket === null) {
    await keychain.forgetPending();
    return failed("denied");
  }
  const answer = await notionBroker(deps.origin, deps.fetch)(TOKEN_PATH, { ticket, verifier });
  const access = answer?.status === 200 ? readAccess(answer.body) : null;
  if (!access) return failed(answer?.status === 401 ? "expired" : "unreachable");
  const saved = await withoutNotion(rt, async () => {
    // Disconnected, signed out or started over while Notion answered: the access must not bring the link back.
    if (!mayUseNotion(rt) || (await keychain.pending()) !== verifier) return false;
    await keychain.saveAccess(access);
    await keychain.forgetPending();
    const before = rt.device.notion;
    // Connected again: what is known of this workspace still holds. Nothing known of another one does.
    const same = access.workspaceId !== null && before.workspaceId === access.workspaceId;
    await setDevices(rt, {
      notion: {
        ...NO_NOTION,
        parts: before.parts,
        consentedAt: rt.deps.clock.now(),
        consent: NOTION_CONSENT_VERSION,
        workspace: access.workspace,
        workspaceId: access.workspaceId,
        syncedAt: same ? before.syncedAt : null,
      },
      ...(same ? {} : { notionRows: EMPTY_STATE }),
    });
    return true;
  });
  if (saved) return { kind: "connected" };
  await revoke(rt, access.accessToken);
  return { kind: "ignored" };
}

/** A part's switch: off stops it and leaves its database as it is; on again, the same one goes on. */
export async function setNotionPart(rt: Runtime, part: SourceName, on: boolean): Promise<void> {
  await withoutNotion(rt, async () => {
    const now = rt.device.notion;
    await setDevice(rt, "notion", {
      ...now,
      parts: { ...now.parts, [part]: on },
      deleted: now.deleted.filter((name) => name !== part),
      problem: null,
    });
  });
}

/**
 * "Verbindung trennen", and the end of the Uni-Login it belongs to: gone from this device first, whatever happens then, and
 * Notion forgets the access too; `false` when it couldn't be told.
 */
export function disconnect(rt: Runtime): Promise<boolean> {
  return withoutNotion(rt, async () => {
    const keychain = notionKeychain(rt.deps.secrets);
    const access = await keychain.access();
    await keychain.forget();
    const { workspaceId } = rt.device.notion;
    await setDevices(rt, { notion: { ...NO_NOTION, workspaceId }, notionRows: afterLink(rt.device.notionRows) });
    return access === null || revoke(rt, access.accessToken);
  });
}
