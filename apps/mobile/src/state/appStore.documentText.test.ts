import { fromBase64url, MAX_TEXT_PACK_BYTES } from "@studium-autopilot/connector/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openTextPack, TEXT_HEAD_BYTES } from "../../../../packages/connector/src/text/readTextPack";
import { openNodeDb } from "../data/testing/nodeDb";
import { NO_DOCUMENT_TEXT } from "../data/deviceRepo";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { documentTextLine } from "../screens/settings/assistantText";
import { closeStore, closeStores, DEMO_REFRESH_TEST_MS, linked, NOON, open, platform } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

type Linked = Awaited<ReturnType<typeof linked>>;

const textPuts = (opened: Linked) =>
  opened.server.requests.filter((request) => request.method === "PUT" && request.url.endsWith("/v1/text"));

async function sentText(opened: Linked) {
  await vi.waitFor(
    () =>
      expect(
        opened.store.getSnapshot().connector.text?.at ?? opened.store.getSnapshot().connector.text?.problem,
      ).not.toBeNull(),
    { timeout: 60_000 },
  );
  return textPuts(opened);
}

/** The pack as the server would open it: with the K and link id the app linked with. */
async function opened(link: Linked, pack: Uint8Array) {
  const body = JSON.parse(link.server.requests[1]?.body as string) as { key: string };
  const stored = JSON.parse((await link.env.secrets.get("connector.link")) ?? "{}") as { id: string };
  const store = {
    size: pack.length,
    uploaded: NOON,
    head: pack.slice(0, TEXT_HEAD_BYTES),
    read: async (at: number, length: number) => pack.slice(at, at + length),
  };
  return openTextPack(platform, fromBase64url(body.key) as Uint8Array, stored.id, store);
}

/** `link` closed and opened again as agreed to under consent `version`, with no pack sent yet. */
async function atConsent(link: Linked, version: number) {
  await closeStore(link.store);
  const db = openNodeDb(link.env.dbPath);
  const row = await db.get<{ value: string }>("SELECT value FROM device_value WHERE key = 'connector'");
  const values = JSON.parse(row?.value ?? "{}") as Record<string, unknown>;
  await db.run("UPDATE device_value SET value = ? WHERE key = 'connector'", [
    JSON.stringify({ ...values, consentVersion: version, text: NO_DOCUMENT_TEXT }),
  ]);
  await db.close();
  const before = link.server.requests.length;
  const again = await open({ env: link.env, server: link.server });
  return { ...again, outcome: link.outcome, before };
}

describe("the documents' text for the assistant", () => {
  it("goes with a new link: the downloaded ILIAS PDFs' pages, sealed under K, newest first, within the cap", async () => {
    const link = await linked();
    const [put] = await sentText(link);
    const pack = put?.body as Uint8Array;
    expect(pack.length).toBeLessThanOrEqual(MAX_TEXT_PACK_BYTES);
    const read = await opened(link, pack);
    if (!read) throw new Error("the pack doesn't open under the link's K");
    expect(read.directory.documents.length).toBeGreaterThan(0);
    // ILIAS's files only, under their place in the student's folder.
    expect(
      read.directory.documents
        .filter((document) => document.path.startsWith("Documents/") || !document.path.endsWith(".pdf"))
        .map((document) => document.path),
    ).toEqual([]);
    const first = read.directory.documents[0];
    if (!first) throw new Error("no document");
    const pages = await read.pages(first, 1, 100_000);
    expect(pages.kind === "ok" && pages.pages.some((page) => page.text.trim() !== "")).toBe(true);
    // Nothing of it is readable without K.
    expect(new TextDecoder().decode(pack)).not.toContain(first.title);
    const { text } = link.store.getSnapshot().connector;
    expect(text).toMatchObject({ documents: read.directory.documents.length, left: 0, problem: null, at: NOON });
    expect(documentTextLine(text ?? { at: null, documents: 0, left: 0, problem: null }, "2026-11-11").detail).toMatch(
      /^\d+ Unterlagen · gesendet heute 12:00$/,
    );
  });

  it("sends nothing again while the documents are the same", async () => {
    const link = await linked();
    await sentText(link);
    link.advance(2 * 3_600_000);
    await link.store.foreground();
    await link.store.actions.account.refresh();
    await vi.waitFor(() => expect(link.store.getSnapshot().connections.refresh.running).toBe(false), {
      timeout: 60_000,
    });
    expect(textPuts(link)).toHaveLength(1);
  });

  it("goes again once a PDF whose reading failed is read at a later start (bug: not until another file changed)", async () => {
    const env = createTestEnvironment();
    const pageTexts = env.deps({ now: () => NOON }).pageTexts ?? expect.fail("fixture: nothing reads PDFs");
    let failing: string | null = null;
    const link = await linked(null, env, {
      pageTexts: (path) => (path === (failing ??= path) ? Promise.reject(new Error("crashed")) : pageTexts(path)),
    });
    await sentText(link);
    await closeStore(link.store);
    const again = { ...(await open({ env, server: link.server })), outcome: link.outcome };
    again.advance(2 * 3_600_000);
    await again.store.actions.account.refresh();
    await vi.waitFor(() => expect(textPuts(again)).toHaveLength(2), { timeout: 30_000 });
    const [without, complete] = await Promise.all(
      textPuts(again).map(async (put) => {
        const pack = await opened(again, put.body as Uint8Array);
        return pack?.directory.documents.map((document) => document.path) ?? [];
      }),
    );
    expect(complete?.filter((path) => !without?.includes(path))).toEqual([String(failing).replace("Documents/", "")]);
  });

  it("waits for the notice of consent 5 on a link agreed to before it, then goes", async () => {
    const link = await atConsent(await linked(), 4);
    await link.store.foreground();
    expect(link.store.getSnapshot().connector).toMatchObject({ consentNotice: 4, text: null });
    expect(link.server.requests.slice(link.before).some((request) => request.url.endsWith("/v1/text"))).toBe(false);
    await link.store.actions.connector.consentNoticeSeen();
    await vi.waitFor(() => expect(link.store.getSnapshot().connector.text?.at).toBe(NOON), { timeout: 60_000 });
    expect(link.server.requests.slice(link.before).filter((request) => request.url.endsWith("/v1/text"))).toHaveLength(
      1,
    );
  });

  it("says so where the server keeps no text yet, and asks again only a day later", async () => {
    const link = await linked("text-off");
    await sentText(link);
    const { text } = link.store.getSnapshot().connector;
    expect(text?.problem).toBe("off");
    expect(documentTextLine(text ?? { at: null, documents: 0, left: 0, problem: null }, "2026-11-11")).toMatchObject({
      detail: "Auf dem Server noch nicht verfügbar",
      warn: false,
    });
    link.advance(2 * 3_600_000);
    await link.store.foreground();
    expect(textPuts(link)).toHaveLength(1);
  });

  it("goes with the link: Alle trennen und löschen forgets it", async () => {
    const link = await linked();
    await sentText(link);
    expect(await link.store.actions.connector.disconnectAll()).toBe("deleted");
    expect(link.store.getSnapshot().connector.text).toBeNull();
    expect(link.server.routes().at(-1)).toBe("DELETE /v1/link");
  });
});
