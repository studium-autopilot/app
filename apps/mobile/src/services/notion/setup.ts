/**
 * Connecting and disconnecting Notion. The student agrees, allows the access on Notion's own page in the browser, and comes back
 * by our server's link (`packages/notion/src/broker.ts`); then the app makes the databases of the parts they picked and fills
 * them. Nothing goes anywhere before they agreed.
 */
import { base64url } from "@studium-autopilot/connector/client";
import {
  CONNECT_PATH,
  EMPTY_STATE,
  READY_PATH,
  readAccess,
  REVOKE_PATH,
  SIGN_IN_MS,
  TOKEN_PATH,
  type NotionReturn,
  type SourceName,
} from "@studium-autopilot/notion";
import { notionBroker } from "../../native/notionHttp";
import { setDevice, setDevices, type Runtime } from "../runtime";
import { notionKeychain } from "./keychain";
import { mayUseNotion, withoutNotion } from "./sync";
import { NO_NOTION, NOTION_CONSENT_VERSION } from "./values";

/** Why connecting stopped: said no in Notion, took too long or came from elsewhere, or our server or Notion can't be reached. */
export type ConnectFailure = "denied" | "expired" | "unreachable" | "off" | "signed-out";
/** `ignored`: a sign-in, or the answer to one, that no longer counts, as another was started or the link ended since. */
export type ConnectStart = { kind: "opened" } | { kind: "ignored" } | { kind: "failed"; reason: ConnectFailure };
export type ConnectEnd = { kind: "connected" } | { kind: "ignored" } | { kind: "failed"; reason: ConnectFailure };

const failed = (reason: ConnectFailure) => ({ kind: "failed" as const, reason });

/** Whether our server takes the sign-in now, asked before the student is sent to the browser. */
async function ready(rt: Runtime): Promise<ConnectFailure | null> {
  const deps = rt.deps.notion;
  if (!deps) return "off";
  const answer = await notionBroker(deps.origin, deps.fetch)(READY_PATH, null);
  if (answer === null) return "unreachable";
  return answer.status === 204 ? null : "off";
}

const hexBytes = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));

/** "Zustimmen und verbinden": opens Notion's page in the browser. Tapped again, it starts over. */
export async function startConnect(rt: Runtime): Promise<ConnectStart> {
  const deps = rt.deps.notion;
  if (!deps || !mayUseNotion(rt)) return failed(deps ? "signed-out" : "off");
  let { signIn } = rt.notion;
  const wanted = () => rt.notion.signIn === signIn && mayUseNotion(rt);
  const refused = await ready(rt);
  if (refused) return failed(refused);
  const verifier = base64url(Uint8Array.from({ length: 32 }, () => Math.floor(rt.deps.random() * 256)));
  const challenge = base64url(hexBytes(await rt.deps.sha256(new TextEncoder().encode(verifier))));
  if (!wanted()) return { kind: "ignored" };
  signIn = ++rt.notion.signIn;
  const keychain = notionKeychain(rt.deps.secrets);
  await keychain.savePending({ verifier, startedAt: rt.deps.clock.now() });
  if (!wanted()) {
    if ((await keychain.pending())?.verifier === verifier) await keychain.forgetPending();
    return { kind: "ignored" };
  }
  await deps.open(`${deps.origin}${CONNECT_PATH}?c=${challenge}`);
  return { kind: "opened" };
}

/** Notion forgets an access; whether it said so. */
async function revoke(rt: Runtime, accessToken: string): Promise<boolean> {
  const deps = rt.deps.notion;
  const answer = deps ? await notionBroker(deps.origin, deps.fetch)(REVOKE_PATH, { accessToken }) : null;
  return answer?.status === 204;
}

/** The way back from the browser: the access for the ticket, if this app started the sign-in and it is still the same one. */
export async function finishConnect(rt: Runtime, back: NotionReturn): Promise<ConnectEnd> {
  const deps = rt.deps.notion;
  const keychain = notionKeychain(rt.deps.secrets);
  const { signIn } = rt.notion;
  const pending = await keychain.pending();
  const challenge = pending && base64url(hexBytes(await rt.deps.sha256(new TextEncoder().encode(pending.verifier))));
  if (back.kind === "denied") {
    if (challenge !== null && back.challenge !== null && back.challenge !== challenge) return { kind: "ignored" };
    if (back.challenge === challenge) await keychain.forgetPending();
    return failed("denied");
  }
  if (!deps || !mayUseNotion(rt)) return failed(deps ? "signed-out" : "off");
  if (!pending || rt.deps.clock.now() - pending.startedAt > SIGN_IN_MS) return failed("expired");
  if (challenge !== back.challenge) return failed("expired");
  const answer = await notionBroker(deps.origin, deps.fetch)(TOKEN_PATH, {
    ticket: back.ticket,
    verifier: pending.verifier,
  });
  if (answer === null || answer.status === 502) return failed("unreachable");
  const access = answer.status === 200 ? readAccess(answer.body) : null;
  if (!access) return failed(answer.status === 503 ? "off" : "expired");
  // Disconnected, signed out or started over while Notion answered: the access must not bring the link back.
  const wanted = () => rt.notion.signIn === signIn && mayUseNotion(rt);
  const saved = await withoutNotion(rt, async () => {
    if (!wanted()) return false;
    await keychain.forgetPending();
    if (!wanted()) return false;
    await keychain.saveAccess(access);
    if (!wanted()) {
      await keychain.forgetAccess();
      return false;
    }
    const before = rt.device.notion;
    // Connected again after Notion ended the access: the same databases go on. Those of another workspace aren't found and
    // made anew.
    const same =
      before.consentedAt !== null && access.workspaceId !== null && before.workspaceId === access.workspaceId;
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

/** "Verbindung trennen": Notion forgets the access too. Offline it goes from this device all the same, and `false` says so. */
export async function disconnect(rt: Runtime): Promise<boolean> {
  rt.notion.signIn++;
  return withoutNotion(rt, async () => {
    const keychain = notionKeychain(rt.deps.secrets);
    const access = await keychain.access();
    const revoked = access === null || (await revoke(rt, access.accessToken));
    await keychain.forget();
    await setDevices(rt, { notion: NO_NOTION, notionRows: EMPTY_STATE });
    return revoked;
  });
}
