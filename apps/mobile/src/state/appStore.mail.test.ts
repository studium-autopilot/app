import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

describe("the Postfach's access", () => {
  it("has no mailbox without a login, and the demo's in demo mode, also in a binary without the mail module", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    expect(await store.actions.mail.mailAccess()).toEqual({ kind: "no-login" });
    expect(await store.actions.account.saveUniLogin("demo", "x")).toBe("demo");
    const access = await store.actions.mail.mailAccess();
    if (access.kind !== "ready") throw new Error(access.kind);
    // The same mailbox on every ask, so the Postfach keeps its lists while the login stays.
    expect((await store.actions.mail.mailAccess()) as unknown).toEqual(access);
    const inbox = await access.mailbox.list("inbox", { count: 3 });
    expect(inbox.kind === "ok" && inbox.value.mails.length).toBe(3);
  });

  it("keeps an opened attachment in the cache until the mail closes, and clears the cache on signing out", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.account.saveUniLogin("demo", "x");
    const one = await store.actions.mail.cacheMailAttachment(
      "Merkblatt: Prüfung/Anmeldung.pdf",
      new Uint8Array([37, 80, 68, 70]),
    );
    expect(one.path).toMatch(/^tmp\/postfach\/[a-z0-9]+\/Merkblatt - Prüfung-Anmeldung\.pdf$/);
    expect(existsSync(join(env.root, one.path))).toBe(true);
    await store.actions.mail.clearMailAttachments([one.path]);
    expect(existsSync(join(env.root, one.path))).toBe(false);
    // Only a path the cache made: never the folder of anything else passed back.
    mkdirSync(join(env.root, "Documents", "Kurs"), { recursive: true });
    writeFileSync(join(env.root, "Documents", "Kurs", "Folien.pdf"), "own");
    await store.actions.mail.clearMailAttachments([
      "Documents/Kurs/Folien.pdf",
      "tmp/postfach/../../Documents/Kurs/x.pdf",
    ]);
    expect(existsSync(join(env.root, "Documents", "Kurs", "Folien.pdf"))).toBe(true);
    const two = await store.actions.mail.cacheMailAttachment("Folien.pdf", new Uint8Array([1]));
    await store.actions.account.removeUniLogin();
    expect(existsSync(join(env.root, two.path))).toBe(false);
    expect(await store.actions.mail.mailAccess()).toEqual({ kind: "no-login" });
  });

  it("remembers the sending address and the signature in the Keychain and forgets them on signing out", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.account.saveUniLogin("demo", "x");
    await store.actions.mail.setMailFrom("Alex Beispiel <alex.beispiel@student.example.org>");
    expect(await store.actions.mail.mailFrom()).toBe("Alex Beispiel <alex.beispiel@student.example.org>");
    await store.actions.mail.setMailSignature("Alex Beispiel");
    expect(await store.actions.mail.mailSignature()).toBe("Alex Beispiel");
    await store.actions.account.removeUniLogin();
    expect(await store.actions.mail.mailFrom()).toBeNull();
    expect(await store.actions.mail.mailSignature()).toBeNull();
  });
});
