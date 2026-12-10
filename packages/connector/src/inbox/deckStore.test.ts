/**
 * The sender over an inbox in memory, asked directly: a send decides by the stored digest and names the sealed title, and never
 * opens the waiting deck (its blob is never decrypted or inflated); a write refused by a change in between is tried again on what
 * holds then. Through the tool: `sendTool.test.ts`; on D1: `apps/connector/src/inbox.test.ts`, `inboxRaces.test.ts`.
 */
import { describe, expect, it } from "vitest";
import { readSentDeck } from "@studium-autopilot/core";
import type { Platform } from "../crypto";
import type { InboxStore } from "../store";
import { callTool, errorOf, memoryInbox, MONDAY_MS, nodePlatform, testDeckSender, testHandler, TEST_GRANT, TEST_KEY, TEST_LINK } from "../testing";
import { sealDeck } from "./deckBlob";
import { deckDigest, openTitle, sealTitle } from "./deckCheck";
import { deckPayload, type DeckPayload } from "./deckPayload";
import { deckSender } from "./deckStore";

const clock = { now: () => MONDAY_MS };
const base = nodePlatform();
const WAITING = "deck-waiting-0123456789";

function payloadOf(text: string, title = "Testvokabeln"): DeckPayload {
  const read = readSentDeck(text);
  if (read.kind !== "deck") throw new Error(read.kind);
  return deckPayload(title, "B110", read.notes, read.kept);
}

/** nodePlatform, counting what is decrypted (a deck's blob, a title) and inflated. */
function counting() {
  const opened = { deck: 0, title: 0, gunzip: 0 };
  const platform: Platform = {
    ...base,
    crypto: {
      ...base.crypto,
      aesGcmDecrypt: async (key, iv, data, aad) => {
        const what = new TextDecoder().decode(aad);
        if (what.startsWith("studium-autopilot deck v")) opened.deck++;
        else if (what.startsWith("studium-autopilot deck title v")) opened.title++;
        else throw new Error(`decrypted ${what}`);
        return base.crypto.aesGcmDecrypt(key, iv, data, aad);
      },
    },
    gunzip: async (data, maxBytes) => (opened.gunzip++, base.gunzip(data, maxBytes)),
  };
  return { platform, opened };
}

/** An inbox whose link holds `grantId`'s deck: `blob` sealed (or noise), its title sealed, and `digest`. */
async function holding(options: { grantId?: string; blob: Uint8Array; digest: Uint8Array; title?: string }) {
  const inbox = memoryInbox();
  const title = await sealTitle(base, TEST_KEY, TEST_LINK, WAITING, options.title ?? "Wartendes Deck");
  inbox.decks.set(TEST_LINK, { id: WAITING, linkId: TEST_LINK, grantId: options.grantId ?? TEST_GRANT, sentAt: MONDAY_MS - 60_000, expiresAt: MONDAY_MS + 86_400_000, sealed: options.blob, digest: options.digest, title });
  return inbox;
}

const digestOf = (payload: DeckPayload) => deckDigest(base, TEST_KEY, JSON.stringify(payload));

describe("a send against the deck that waits", () => {
  const payload = payloadOf("Haus :: house\nBaum :: tree");

  it("answers unchanged from the stored digest alone: the blob is noise and is never opened", async () => {
    const inbox = await holding({ blob: new Uint8Array(200).fill(9), digest: await digestOf(payload) });
    const { platform, opened } = counting();
    const sender = deckSender({ inbox: inbox.store, platform, clock, key: TEST_KEY, linkId: TEST_LINK, grantId: TEST_GRANT });
    for (const replace of [false, true]) expect(await sender.send(payload, replace)).toEqual({ kind: "unchanged", id: WAITING, expiresAt: MONDAY_MS + 86_400_000 });
    expect([opened, inbox.calls.put]).toEqual([{ deck: 0, title: 0, gunzip: 0 }, 0]);
  });

  it("isn't unchanged when the digest differs, though the blob holds the same notes: deck_waiting names the sealed title, replace=true replaces", async () => {
    const inbox = await holding({ blob: await sealDeck(base, TEST_KEY, TEST_LINK, WAITING, payload), digest: await digestOf(payloadOf("Tisch :: table")) });
    const { platform, opened } = counting();
    const sender = deckSender({ inbox: inbox.store, platform, clock, key: TEST_KEY, linkId: TEST_LINK, grantId: TEST_GRANT });
    expect(await sender.send(payload, false)).toEqual({ kind: "waiting", own: { title: "Wartendes Deck", sentAt: MONDAY_MS - 60_000 } });
    expect(opened).toEqual({ deck: 0, title: 1, gunzip: 0 });
    expect((await sender.send(payload, true)).kind).toBe("replaced");
    expect(opened).toEqual({ deck: 0, title: 1, gunzip: 0 });
    expect(inbox.decks.get(TEST_LINK)?.digest).toEqual(await digestOf(payload));
  });

  it("of another grant is never this grant's unchanged, even with the same digest, and its title is never opened", async () => {
    const inbox = await holding({ grantId: "grant-2", blob: new Uint8Array(200).fill(9), digest: await digestOf(payload) });
    const { platform, opened } = counting();
    const sender = deckSender({ inbox: inbox.store, platform, clock, key: TEST_KEY, linkId: TEST_LINK, grantId: TEST_GRANT });
    for (const replace of [false, true]) expect(await sender.send(payload, replace)).toEqual({ kind: "waiting", own: null });
    expect(opened).toEqual({ deck: 0, title: 0, gunzip: 0 });
  });

  it("stores the digest of the exact JSON it sealed and a title that opens only for its own deck id", async () => {
    const inbox = memoryInbox();
    const sent = await testDeckSender(clock, inbox.store).send(payload, false);
    const stored = inbox.decks.get(TEST_LINK);
    expect(sent.kind).toBe("queued");
    expect(stored?.digest).toEqual(await digestOf(payload));
    expect(await openTitle(base, TEST_KEY, TEST_LINK, stored?.id ?? "", stored?.title ?? new Uint8Array())).toBe("Testvokabeln");
    expect(await openTitle(base, TEST_KEY, TEST_LINK, WAITING, stored?.title ?? new Uint8Array())).toBeNull();
    expect(await openTitle(base, new Uint8Array(32).fill(4), TEST_LINK, stored?.id ?? "", stored?.title ?? new Uint8Array())).toBeNull();
  });
});

describe("a write the store refused", () => {
  const payload = payloadOf("Haus :: house");

  it("is tried again on what holds then: another grant's deck went in and the app took it before the re-read, so this one goes in", async () => {
    const inbox = memoryInbox();
    let first = true;
    const store: InboxStore = {
      ...inbox.store,
      async put(deck, rules) {
        if (!first) return inbox.store.put(deck, rules);
        first = false;
        inbox.decks.set(TEST_LINK, { ...deck, id: "deck-other", grantId: "grant-2" });
        const written = await inbox.store.put(deck, rules);
        inbox.decks.delete(TEST_LINK);
        return written;
      },
    };
    expect((await testDeckSender(clock, store).send(payload, false)).kind).toBe("queued");
    expect(inbox.calls).toEqual({ state: 2, put: 2 });
  });

  it("twice with nothing to say why answers busy, which the tool gives as rate_limited after a second, not as an ended connection", async () => {
    const inbox = memoryInbox();
    const store: InboxStore = { ...inbox.store, put: async (deck, rules) => (await inbox.store.put(deck, rules), inbox.decks.clear(), false) };
    expect(await testDeckSender(clock, store).send(payload, false)).toEqual({ kind: "busy" });
    const { handle } = await testHandler({ clock, deck: testDeckSender(clock, store) });
    const error = errorOf(await callTool(handle, "send_flashcards", { title: "T", cards: "Haus :: house" })) as unknown as { code: string; retry_after: number; message: string };
    expect([error.code, error.retry_after]).toEqual(["rate_limited", 1]);
    expect(error.message).toContain("changed while this one was being sent");
  });
});
