/**
 * What lets `POST /v1/link` make a link, checked before D1 is asked anything: an attestation from a genuine install of the app
 * (phase 4), of a kind whose attester is on (`attest/attester.ts`; without a kind, App Attest), or the invite (Philip, the e2e,
 * testers he gives it to). The invite never goes into the app (docs/connector.md › Limits). An attested link gets the id its
 * challenge names, so one attestation makes at most one link.
 */
import type { ServerDeps } from "../deps";
import { jsonResponse, type HttpResponse } from "../http";
import { attesterOf, DEFAULT_KIND, isProofKind, kindOff, UNREADABLE, type Attester } from "../attest/attester";
import { OPEN_KIND } from "../attest/work";
import { challengeLink } from "../attest/challenge";
import { linkClientData } from "../client/contract";
import { inviteRefusal } from "./invite";

/** `kind`: the attester's that let it in, null for the invite. */
export type LinkGate = { ok: true; id: string | null; kind: string | null } | { ok: false; response: HttpResponse };

const refused = (status: number, error: string): LinkGate => ({ ok: false, response: jsonResponse(status, { error }) });

type Body = Record<string, unknown> | null;

/**
 * The attester a request names in `kind` (the challenge's body, a link's attestation), absent meaning App Attest; a refusal when
 * the kind is malformed (400) or off (403 `<kind>_off`). `open` is the link's own (`openLink`), never the registry's.
 */
export function attesterFor(
  deps: ServerDeps,
  kind: unknown,
): { ok: true; attester: Attester } | { ok: false; status: number; error: string } {
  const named = kind ?? DEFAULT_KIND;
  if (!isProofKind(named)) return { ok: false, status: 400, error: "invalid_request" };
  const attester = named === OPEN_KIND ? (deps.openLink?.attester ?? null) : attesterOf(deps.attesters ?? [], named);
  return attester ? { ok: true, attester } : { ok: false, status: 403, error: kindOff(named) };
}

/** `id`: the link's id when an attestation let it in (its challenge's), null for an invited one (a random id). */
export async function linkGate(deps: ServerDeps, body: Body): Promise<LinkGate> {
  const attestation = body?.attestation;
  if (attestation === undefined) {
    const uninvited = await inviteRefusal(deps, body?.invite);
    return uninvited === null ? { ok: true, id: null, kind: null } : { ok: false, response: uninvited };
  }
  const proof =
    typeof attestation === "object" && attestation !== null && !Array.isArray(attestation)
      ? (attestation as Record<string, unknown>)
      : null;
  // The switch before the shape, as before kinds: an app gets `app_attest_off` whatever it sent while App Attest is off.
  const found = attesterFor(deps, proof?.kind);
  if (!found.ok) return refused(found.status, found.error);
  if (proof === null) return refused(400, "invalid_request");
  const id = await challengeLink(deps, proof.challenge);
  if (id === null) return refused(403, "challenge_expired");
  const clientData = linkClientData(
    proof.challenge as string,
    typeof body?.upload_secret === "string" ? body.upload_secret : "",
  );
  const check = await found.attester.verify(proof, clientData, deps.clock.now());
  const kind = found.attester.kind;
  if (check.ok) return { ok: true, id, kind };
  if (check.reason === UNREADABLE) return refused(400, "invalid_request");
  // A short proof of work says nothing about the server's configuration: anyone may send one.
  if (kind === OPEN_KIND) return refused(403, "device_not_verified");
  deps.alert?.({ alert: "attest_refused", reason: check.reason, ...(kind === DEFAULT_KIND ? {} : { kind }) });
  return refused(403, "device_not_verified");
}
