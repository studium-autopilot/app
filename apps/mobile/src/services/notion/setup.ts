/**
 * Connecting and disconnecting Notion. The student agrees, allows the access on Notion's own page in the browser, and comes back
 * by our server's link (`packages/notion/src/broker.ts`); then the app makes the page and fills it. Nothing goes anywhere before
 * they agreed.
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
} from "@studium-autopilot/notion";
import { notionBroker } from "../../native/notionHttp";
import { setDevice, setDevices, type Runtime } from "../runtime";
import { notionKeychain } from "./keychain";
import { mayUseNotion, stopNotion } from "./sync";
import { NO_NOTION, NOTION_CONSENT_VERSION } from "./values";

/** Why connecting stopped: said no in Notion, took too long or came from elsewhere, or our server or Notion can't be reached. */
export type ConnectFailure = "denied" | "expired" | "unreachable" | "off" | "signed-out";
export type ConnectStart = { kind: "opened" } | { kind: "failed"; reason: ConnectFailure };
export type ConnectEnd = { kind: "connected" } | { kind: "failed"; reason: ConnectFailure };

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
  const refused = await ready(rt);
  if (refused) return failed(refused);
  const verifier = base64url(Uint8Array.from({ length: 32 }, () => Math.floor(rt.deps.random() * 256)));
  const challenge = base64url(hexBytes(await rt.deps.sha256(new TextEncoder().encode(verifier))));
  await notionKeychain(rt.deps.secrets).savePending({ verifier, startedAt: rt.deps.clock.now() });
  await deps.open(`${deps.origin}${CONNECT_PATH}?c=${challenge}`);
  return { kind: "opened" };
}

/** The way back from the browser: the access for the ticket, if this app started the sign-in and it is still the same one. */
export async function finishConnect(rt: Runtime, back: NotionReturn): Promise<ConnectEnd> {
  const deps = rt.deps.notion;
  const keychain = notionKeychain(rt.deps.secrets);
  const pending = await keychain.pending();
  if (back.kind === "denied") {
    await keychain.forgetPending();
    return failed("denied");
  }
  if (!deps || !mayUseNotion(rt)) return failed(deps ? "signed-out" : "off");
  if (!pending || rt.deps.clock.now() - pending.startedAt > SIGN_IN_MS) return failed("expired");
  const challenge = base64url(hexBytes(await rt.deps.sha256(new TextEncoder().encode(pending.verifier))));
  if (challenge !== back.challenge) return failed("expired");
  const answer = await notionBroker(deps.origin, deps.fetch)(TOKEN_PATH, {
    ticket: back.ticket,
    verifier: pending.verifier,
  });
  if (answer === null || answer.status === 502) return failed("unreachable");
  const access = answer.status === 200 ? readAccess(answer.body) : null;
  if (!access) return failed(answer.status === 503 ? "off" : "expired");
  await stopNotion(rt);
  await keychain.saveAccess(access);
  await keychain.forgetPending();
  const before = rt.device.notion;
  // Connected again after Notion ended the access: the same page goes on. A page of another workspace isn't found and made anew.
  const same = before.consentedAt !== null && before.workspace === access.workspace;
  await setDevices(rt, {
    notion: {
      ...NO_NOTION,
      on: true,
      consentedAt: rt.deps.clock.now(),
      consent: NOTION_CONSENT_VERSION,
      workspace: access.workspace,
      syncedAt: same ? before.syncedAt : null,
    },
    ...(same ? {} : { notionRows: EMPTY_STATE }),
  });
  return { kind: "connected" };
}

/** The switch: off stops the syncs, the page and the access stay. */
export async function setNotionOn(rt: Runtime, on: boolean): Promise<void> {
  if (rt.device.notion.consentedAt === null) return;
  if (!on) await stopNotion(rt);
  await setDevice(rt, "notion", { ...rt.device.notion, on, problem: on ? null : rt.device.notion.problem });
}

/** "Neu anlegen" after the student deleted the page there: the next sync makes one, or finds one that is left. */
export async function startOver(rt: Runtime): Promise<void> {
  await stopNotion(rt);
  await setDevices(rt, { notion: { ...rt.device.notion, problem: null }, notionRows: EMPTY_STATE });
}

/** Everything of the link on this device; the page in Notion is the student's and stays. */
export async function forgetNotion(rt: Runtime): Promise<void> {
  await stopNotion(rt);
  await notionKeychain(rt.deps.secrets).forget();
  await setDevices(rt, { notion: NO_NOTION, notionRows: EMPTY_STATE });
}

/** "Verbindung trennen": Notion forgets the access too. Offline it goes from this device all the same, and `false` says so. */
export async function disconnect(rt: Runtime): Promise<boolean> {
  await stopNotion(rt);
  const deps = rt.deps.notion;
  const access = await notionKeychain(rt.deps.secrets).access();
  const answer =
    deps && access
      ? await notionBroker(deps.origin, deps.fetch)(REVOKE_PATH, { accessToken: access.accessToken })
      : null;
  await forgetNotion(rt);
  return access === null || answer?.status === 204;
}
