/**
 * Approving a sign-in in the app (docs/connector.md › Approving in the app): the connector's page opened the app with a request
 * token (`/ki-bestaetigen`); the app asks the server what the sign-in is for, as the page names it, and answers Ja or Nein for
 * this device's link. Ja sends K as a code request does (`newPairingCode`), in the body over TLS, for the server to wrap at once:
 * the same K the code path gives the server, never anything else of the device. Each refusal comes back as its own reason, which
 * the sheet words (`screens/settings/approvalText.ts`).
 */
import type { ApprovalRequest, Call } from "@studium-autopilot/connector/client";
import type { Runtime } from "../runtime";
import { clientOf, forgetLink, keychainOf } from "./common";
import type { StoredLink } from "./keychain";

export type ApprovalProblem =
  /** No connector in this build (the Windows app opens no such link, an old web build). */
  | "unsupported"
  /** This device has no link yet: the consent comes first. */
  | "unlinked"
  /** The sign-in's 10 minutes are over (410). */
  | "expired"
  /** It was answered already, here or on another device (409 `answered`). */
  | "answered"
  /** Every place of the link is taken (409 `full`). */
  | "full"
  /** No request this server made: a link from elsewhere, or cut short (400). */
  | "invalid"
  /** The link's 20 codes of the day are used: an answer counts as one. */
  | "limited"
  | "offline"
  /** The link was deleted on the server meanwhile. */
  | "gone"
  | "refused";

export type ApprovalStop = { kind: "stop"; problem: ApprovalProblem; retryAfter: number | null };
export type ApprovalLook = { kind: "request"; request: ApprovalRequest } | ApprovalStop;
export type ApprovalAnswered = { kind: "answered" } | ApprovalStop;

const stop = (problem: ApprovalProblem, retryAfter: number | null = null): ApprovalStop => ({
  kind: "stop",
  problem,
  retryAfter,
});

/** The errors the server names, by their own reason (`ApprovalRefusal`). */
const REFUSALS: ReadonlyMap<string, ApprovalProblem> = new Map<string, ApprovalProblem>([
  ["expired", "expired"],
  ["answered", "answered"],
  ["full", "full"],
  ["invalid_request", "invalid"],
]);

async function stopOf(rt: Runtime, call: Exclude<Call<unknown>, { kind: "ok" }>): Promise<ApprovalStop> {
  switch (call.kind) {
    case "offline":
      return stop("offline");
    case "gone":
      await forgetLink(rt);
      return stop("gone");
    case "limited":
      return stop("limited", call.retryAfter);
    case "refused":
      return stop(REFUSALS.get(call.error) ?? (call.status >= 500 ? "offline" : "refused"));
  }
}

/** The client and this device's link, or why there is none to answer with. */
async function linked(
  rt: Runtime,
): Promise<{ client: NonNullable<ReturnType<typeof clientOf>>; link: StoredLink } | ApprovalStop> {
  const client = clientOf(rt);
  if (!client) return stop("unsupported");
  const link = rt.connector.linked ? await keychainOf(rt).link() : null;
  return link ? { client, link } : stop("unlinked");
}

/** What the sign-in `token` names asks for, and whether the link has a place left; nothing is answered. */
export async function readApproval(rt: Runtime, token: string): Promise<ApprovalLook> {
  const found = await linked(rt);
  if ("kind" in found) return found;
  const call = await found.client.approval(found.link, token);
  return call.kind === "ok" ? { kind: "request", request: call.value } : stopOf(rt, call);
}

/** Ja (`yes`) or Nein to the sign-in `token` names, for this device's link. */
export async function answerApproval(rt: Runtime, token: string, yes: boolean): Promise<ApprovalAnswered> {
  const found = await linked(rt);
  if ("kind" in found) return found;
  const call = await found.client.answerApproval(found.link, token, yes ? found.link.key : null);
  return call.kind === "ok" ? { kind: "answered" } : stopOf(rt, call);
}
