/**
 * Linking the app to the student's AI assistant and managing the connections (docs/connector.md): the consent given,
 * the app makes K and U, has App Attest (an Android: its gates, `linkGates.ts`) vouch for this install over the server's challenge
 * and U, links, uploads the first snapshot and shows the pairing code. Then: a fresh code per further assistant, "Warst du das?"
 * answered (acknowledge, or
 * Trennen), and "Alle trennen und löschen", which waits in the Keychain while the server can't be reached.
 */
import {
  base64url,
  linkClientData,
  type Connection,
  type LinkClient,
  type LinkCreated,
  type PairingCode,
} from "@studium-autopilot/connector/client";
import type { CreationProof } from "@studium-autopilot/relay";
import { NO_CONNECTOR } from "../../data/deviceRepo";
import type { AppSnapshot } from "../../state/store";
import type { Runtime } from "../runtime";
import {
  cancelSpaced,
  clientOf,
  dropHandoff,
  forgetLink,
  heard,
  keychainOf,
  listingSent,
  setConnector,
} from "./common";
import { canLink, CONSENT_VERSION, KEPT_WITHOUT_CONTACT_MS, type ConnectorDeps } from "./deps";
import type { StoredLink } from "./keychain";
import { linkFailed as failed, linkFailureOf as failure, type LinkFailed, type LinkFailure } from "./linkFailure";
import { linkThroughGates } from "./linkGates";
import { sendSnapshot } from "./send";

export type { LinkFailure };

export type CodeOutcome = { kind: "code"; code: PairingCode; connectorUrl: string } | LinkFailed;

const connectorUrl = (rt: Runtime) => `${rt.deps.connector?.origin ?? ""}/mcp`;

/** Consent given on the sheet: a new link and its first code, or a fresh code for the link this device has. */
export async function connectAssistant(rt: Runtime, snapshot: AppSnapshot): Promise<CodeOutcome> {
  const deps = rt.deps.connector;
  // A new link follows the consent in full, so it announces decks, plan changes, deck deletions and cards as it is made.
  const client = clientOf(rt, true, true, true, true);
  if (!deps || !client || !canLink(deps)) return failed("unsupported");
  if (rt.connector.linked) return newPairingCode(rt);
  const made = deps.proof ? await gatedLink(deps, client, deps.proof) : await appAttestLink(deps, client);
  if (made.kind !== "made") return made;
  const { created, key, secret } = made;
  const link: StoredLink = { linkId: created.linkId, secret, key };
  // The link exists on the server now. Whatever fails on this device from here takes it back: no link is left that the app can't
  // show or end, and no assistant is paired with one that gets no data.
  if (!(await keep(rt, link, created.maxConnections)) || (await sendSnapshot(rt, snapshot, true)) === "broken") {
    await deleteLink(rt, link).catch((error: unknown) => rt.deps.onError?.(error, "connector"));
    return failed("broken");
  }
  return {
    kind: "code",
    code: { code: created.code, expiresAt: created.expiresAt },
    connectorUrl: created.connectorUrl,
  };
}

type Made = { kind: "made"; created: LinkCreated; key: Uint8Array; secret: string } | LinkFailed;

/** An iPhone or iPad: App Attest over the challenge and U, sent as the apps already out send it (no kind). */
async function appAttestLink(deps: ConnectorDeps, client: LinkClient): Promise<Made> {
  const challenge = await client.challenge();
  if (challenge.kind !== "ok") return failure(challenge);
  const key = deps.seal.crypto.randomBytes(32);
  const secret = base64url(deps.seal.crypto.randomBytes(32));
  const attested = await deps.attest.attest(
    await deps.sha256(deps.seal.utf8Encode(linkClientData(challenge.value.challenge, secret))),
  );
  if (attested.kind === "unsupported") return failed("unsupported");
  if (attested.kind !== "ok") return failed("apple");
  const created = await client.link({
    key,
    secret,
    attestation: { challenge: challenge.value.challenge, keyId: attested.keyId, object: attested.object },
  });
  return created.kind === "ok" ? { kind: "made", created: created.value, key, secret } : failure(created);
}

/** Android: its gates in order (`linkGates.ts`). */
async function gatedLink(deps: ConnectorDeps, client: LinkClient, proof: CreationProof): Promise<Made> {
  const key = deps.seal.crypto.randomBytes(32);
  const secret = base64url(deps.seal.crypto.randomBytes(32));
  const made = await linkThroughGates(client, proof, key, secret);
  return made.kind === "made" ? { ...made, key, secret } : made;
}

/** A new link in the Keychain and the device values, with its places for connections; false when either threw. */
async function keep(rt: Runtime, link: StoredLink, maxConnections: number): Promise<boolean> {
  try {
    await keychainOf(rt).saveLink(link);
    rt.connector.linked = true;
    const now = rt.deps.clock.now();
    await setConnector(rt, {
      ...NO_CONNECTOR,
      maxConnections,
      consentedAt: now,
      consentVersion: CONSENT_VERSION,
      contactAt: now,
      deletedAfter: now + KEPT_WITHOUT_CONTACT_MS,
    });
    return true;
  } catch (error) {
    rt.deps.onError?.(error, "connector");
    return false;
  }
}

/** "Weiteren Assistenten verbinden", or a code that ran out: a new one replaces it. */
export async function newPairingCode(rt: Runtime): Promise<CodeOutcome> {
  const client = clientOf(rt);
  const link = await keychainOf(rt).link();
  if (!client || !link) return failed("gone");
  const answer = await client.newCode(link, link.key);
  if (answer.kind === "ok") return { kind: "code", code: answer.value, connectorUrl: connectorUrl(rt) };
  if (answer.kind === "gone") await forgetLink(rt);
  return failure(answer);
}

/**
 * The connections and the deletion date as the server has them (the code sheet asks every few seconds while it is open); the
 * connections as the app now knows them, the last ones heard when the server didn't answer.
 */
export async function refreshConnections(rt: Runtime): Promise<readonly Connection[]> {
  const client = clientOf(rt);
  const link = rt.connector.linked ? await keychainOf(rt).link() : null;
  if (client && link) {
    const sent = listingSent(rt);
    const answer = await client.state(link);
    if (answer.kind === "ok") await heard(rt, answer.value, sent, { deletedAfter: answer.value.deletedAfter });
    else if (answer.kind === "gone") await forgetLink(rt);
  }
  return rt.device.connector.connections;
}

/** "Ja, das war ich", or an ended connection seen: it is no longer new (an ended one is gone then). */
export async function confirmConnection(rt: Runtime, id: string): Promise<void> {
  const client = clientOf(rt);
  const link = await keychainOf(rt).link();
  if (!client || !link) return;
  const answer = await client.acknowledge(link, id);
  if (answer.kind === "gone") return forgetLink(rt);
  if (answer.kind === "ok") await refreshConnections(rt);
}

/**
 * Trennen: the assistant's next call is refused, and a deck and plan changes it sent and the app hasn't taken go with it (the
 * server deletes them with the connection); true once the server confirmed it. Changes already applied stay, with Rückgängig.
 */
export async function endConnection(rt: Runtime, id: string): Promise<boolean> {
  const client = clientOf(rt);
  const link = await keychainOf(rt).link();
  if (!client || !link) return false;
  const answer = await client.endConnection(link, id);
  if (answer.kind === "gone") {
    await forgetLink(rt);
    return true;
  }
  if (answer.kind !== "ok") return false;
  const { connections, decks, plan } = rt.device.connector;
  const sent = new Set(decks.filter((deck) => deck.connection === id).map((deck) => deck.id));
  rt.connector.sentDecks = new Map([...rt.connector.sentDecks].filter(([deckId]) => !sent.has(deckId)));
  await setConnector(rt, {
    connections: connections.filter((connection) => connection.id !== id),
    decks: decks.filter((deck) => !sent.has(deck.id)),
    plan: plan.filter((entry) => entry.connection !== id),
  });
  await refreshConnections(rt);
  return true;
}

/**
 * "Alle trennen und löschen": the link, its snapshot and every connection deleted on the server. Without an answer the link
 * waits in the Keychain to be deleted at the next start or foreground (`retryDeletion`); the app forgets it either way.
 */
export async function disconnectAll(rt: Runtime): Promise<"deleted" | "pending"> {
  const link = await keychainOf(rt).link();
  if (!link) {
    await forgetLink(rt);
    return "deleted";
  }
  return deleteLink(rt, link);
}

/** `link` deleted on the server and forgotten here; without an answer it waits in the Keychain (`retryDeletion`). */
async function deleteLink(rt: Runtime, link: StoredLink): Promise<"deleted" | "pending"> {
  const client = clientOf(rt);
  const answer = client ? await client.deleteLink(link) : ({ kind: "offline" } as const);
  if (answer.kind === "ok" || answer.kind === "gone") {
    await forgetLink(rt);
    return "deleted";
  }
  await keychainOf(rt).markForDeletion(link);
  cancelSpaced(rt);
  rt.connector.linked = false;
  rt.connector.sentDecks = new Map();
  await setConnector(rt, { ...NO_CONNECTOR, deleting: true });
  await dropHandoff(rt);
  return "pending";
}

/** A deletion that waited (offline, or a link an earlier install of the app left in the Keychain). */
export async function retryDeletion(rt: Runtime): Promise<void> {
  const keychain = keychainOf(rt);
  const pending = await keychain.pendingDeletion();
  const client = clientOf(rt);
  if (!pending || !client) return;
  const answer = await client.deleteLink(pending);
  if (answer.kind !== "ok" && answer.kind !== "gone") return;
  // A link made meanwhile stays: only the one that waited goes.
  await keychain.deleted();
  if (rt.device.connector.deleting) await setConnector(rt, { deleting: false });
}

/** How long after the last word from the server a foreground asks it for new connections, when no refresh does. */
export const CHECK_IN_AFTER_MS = 60 * 60_000;

/** The app came to the foreground: a deletion that waited is tried again, and the connections are asked for when they are old. */
export async function checkIn(rt: Runtime): Promise<void> {
  await retryDeletion(rt);
  const last = rt.device.connector.contactAt;
  if (rt.connector.linked && (last === null || rt.deps.clock.now() - last >= CHECK_IN_AFTER_MS))
    await refreshConnections(rt);
}
