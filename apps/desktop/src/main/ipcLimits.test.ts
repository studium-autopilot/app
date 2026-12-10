import type { IpcMain } from "electron";
import { describe, expect, it } from "vitest";
import { CHANNELS } from "../channels";
import { registerIpc, type IpcDeps } from "./ipc";
import type { UniGate } from "./uni/gate";
import { MAX_BODY_CHARS, MAX_BYTES, checkBytes, checkRequest } from "./wire";

type Handler = (event: unknown, ...args: unknown[]) => unknown;

const REQUEST = { url: "https://ovidius.uni-tuebingen.de/ilias.php", method: "GET", headers: {}, body: null, redirect: "follow", timeoutMs: 1000, maxBytes: 1000 };

describe("what one call may carry", () => {
  it("refuses bytes past MAX_BYTES and a form body past MAX_BODY_CHARS before anything uses them", () => {
    expect(checkBytes(new Uint8Array(16)).byteLength).toBe(16);
    expect(() => checkBytes(new Uint8Array(MAX_BYTES + 1))).toThrow("bad bytes");
    expect(checkRequest({ ...REQUEST, method: "POST", body: "a=b" }).body).toBe("a=b");
    expect(() => checkRequest({ ...REQUEST, method: "POST", body: "x".repeat(MAX_BODY_CHARS + 1) })).toThrow("bad body");
  });

  it("refuses a uni request under an id still in flight, so it can't take the first one's abort", async () => {
    const handlers = new Map<string, Handler>();
    const signals: AbortSignal[] = [];
    let finish: () => void = () => undefined;
    const gate = {
      text: async (_request: unknown, signal: AbortSignal) => {
        signals.push(signal);
        await new Promise<void>((resolve) => (finish = resolve));
        return { status: 200, url: REQUEST.url, headers: {}, body: "" };
      },
    } as unknown as UniGate;
    registerIpc({ handle: (channel: string, run: Handler) => handlers.set(channel, run), on: () => undefined } as unknown as IpcMain, { gate } as unknown as IpcDeps);
    const sender = { isDestroyed: () => false, send: () => undefined };
    const event = { senderFrame: { url: "app://studium/" }, sender };
    const first = Promise.resolve(handlers.get(CHANNELS.uniText)?.(event, 5, REQUEST));
    await new Promise((resolve) => setTimeout(resolve, 0));
    await expect(Promise.resolve().then(() => handlers.get(CHANNELS.uniText)?.(event, 5, REQUEST))).rejects.toThrow("in use");
    await handlers.get(CHANNELS.uniAbort)?.(event, 5);
    expect(signals.map((signal) => signal.aborted)).toEqual([true]);
    finish();
    await first;
    // Once the first is through, the id is free again.
    const again = Promise.resolve(handlers.get(CHANNELS.uniText)?.(event, 5, REQUEST));
    await new Promise((resolve) => setTimeout(resolve, 0));
    finish();
    expect(await again).toMatchObject({ ok: true });
  });
});
