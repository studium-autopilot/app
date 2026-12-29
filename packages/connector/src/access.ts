/**
 * A bearer token on `/mcp` → its grant → the student's snapshot, in one store read: the token names its grant, its SHA-256 must
 * be a live access token of that grant for this MCP URL, and K unwrapped under the token opens the snapshot. Only the request
 * that holds the token holds K and the plaintext, in memory; nothing decrypted is stored. The same K seals a deck the grant sends
 * (`inbox/deckStore.ts`), without the snapshot being opened: an inbox only a link whose app announced it shows sent decks has, so
 * only such a link's tokens are offered `send_flashcards` (`tools/registry.ts`). Likewise the plan inbox, where `update_study_plan`
 * seals a Lernplan change under K, only for a link whose app announced it applies them, and only from a store that keeps them;
 * `delete_flashcards` writes there too, only for such a link whose app also announced it deletes decks.
 * A link whose app also uploads its cards (`CARDS_HEADER`) gets the card tools over its card pack, a longer queue, and its new decks
 * in that queue too (`inbox/queuedDecks.ts`), on a store that keeps the packs; one that announced `PAGES_HEADER` as well the tools
 * of the student's own pages.
 * The text pack likewise, only for a link that stored one on a store that keeps text (`text/textAccess.ts`). And a file from the
 * student's device, only for such a link whose app answers file requests, on a server that waits for them (`file/fileAccess.ts`).
 */
import type { Clock } from "@studium-autopilot/core";
import { cardLoader } from "./cards/cardAccess";
import { queueFor } from "./client/contract";
import type { Platform } from "./crypto";
import { fileFetcher, type FileWaking } from "./file/fileAccess";
import { deckSender } from "./inbox/deckStore";
import { queuedDecks } from "./inbox/queuedDecks";
import { hashSecret, tokenOwner, unwrapKey } from "./keys";
import { planWriter } from "./plan/planStore";
import { openSnapshot } from "./snapshotBlob";
import type { Access, Authenticator, ConnectorStore, LinkRecord, SnapshotLoad } from "./store";
import { readBudget } from "./text/readBudget";
import { textCallLimiter, textLoader } from "./text/textAccess";

async function load(platform: Platform, key: Uint8Array, link: LinkRecord): Promise<SnapshotLoad> {
  if (link.snapshot === null || link.uploadedAt === null) return { kind: "none" };
  const read = await openSnapshot(platform, key, link.id, link.snapshot);
  if (read.kind !== "ok") return { kind: "unreadable" };
  return {
    kind: "ok",
    record: { snapshot: read.snapshot, uploadedAt: link.uploadedAt, checkedAt: link.checkedAt ?? link.uploadedAt },
  };
}

export function grantAuthenticator(deps: {
  store: ConnectorStore;
  platform: Platform;
  clock: Clock;
  files?: FileWaking;
}): Authenticator {
  const { store, platform, clock } = deps;
  const textCalls = textCallLimiter();
  const textReads = readBudget();
  return {
    async authenticate(token, resource): Promise<Access | null> {
      const grantId = tokenOwner(token);
      if (grantId === null) return null;
      const found = await store.grantWithLink(grantId);
      if (found === null) return null;
      const { grant, link } = found;
      const plans = link.plan ? store.plans : undefined;
      const now = clock.now();
      if (grant.endedAt !== null || grant.resource !== resource) return null;
      const hash = await hashSecret(platform, token);
      const slot = grant.tokens.access.find((candidate) => candidate.hash === hash && candidate.expiresAt > now);
      if (!slot) return null;
      const key = await unwrapKey(platform, platform.utf8Encode(token), "access", grant.id, slot.key);
      if (key === null) return null;
      const cards = plans && link.deletes && link.cards && store.text ? store.cards : undefined;
      const own = { platform, clock, key, linkId: link.id, grantId: grant.id };
      const plan = plans ? planWriter({ ...own, plans, caps: queueFor(cards !== undefined, link.pages) }) : undefined;
      const packs = store.text
        ? { text: store.text, platform, clock, key, link, calls: textCalls, reads: textReads }
        : undefined;
      return {
        grantId: grant.id,
        snapshot: () => load(platform, key, link),
        ...(link.decks ? { deck: cards && plan ? queuedDecks(plan) : deckSender({ ...own, inbox: store.inbox }) } : {}),
        ...(plan ? { plan } : {}),
        ...(plans && link.deletes ? { deletes: true as const } : {}),
        ...(cards && packs ? { cards: cardLoader({ ...packs, cards }) } : {}),
        ...(cards && packs && link.pages ? { pages: true as const } : {}),
        ...(packs && (link.textAt ?? null) !== null ? { text: textLoader(packs) } : {}),
        ...(store.files && deps.files && (link.fileKind ?? null) !== null
          ? {
              file: fileFetcher({
                files: store.files,
                platform,
                clock,
                key,
                link,
                client: grant.client,
                confirmed: grant.acknowledgedAt !== null,
                waking: deps.files,
              }),
            }
          : {}),
      };
    },
  };
}
