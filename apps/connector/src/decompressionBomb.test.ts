/**
 * A decompression bomb in an attacker's own snapshot (security review 17.11.2026, finding 6). The server can't read what it stores,
 * so it took any sealed bytes and inflated them whole on every tool call: 204 KB sealed became 200 MB, in a Worker of 128 MB. Now
 * the upload is at most 64 KB and inflating stops as soon as the output passes 2 MB, fed in slices so it never runs far past.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { webPlatform, type WebGlobals } from "@studium-autopilot/connector";
import { toolText } from "./testingAttacks";
import type { D1Database } from "./d1Store";
import { appCall, connect, linkDevice, newCode, platform, testDatabase, testServer, type TestLink } from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

const MB = 1024 * 1024;

/** Gzip of a JSON snapshot whose one string is `megabytes` of the same letter, sealed for `link` as the app would. */
async function bomb(link: TestLink, megabytes: number): Promise<Uint8Array> {
  const json = Buffer.concat([Buffer.from('{"v":1,"x":"'), Buffer.alloc(megabytes * MB, 0x61), Buffer.from('"}')]);
  const iv = randomBytes(12);
  const sealed = await platform.crypto.aesGcmEncrypt(
    link.key,
    iv,
    new Uint8Array(gzipSync(json, { level: 9 })),
    new Uint8Array([...Buffer.from(link.id), 1]),
  );
  return new Uint8Array([1, ...iv, ...sealed]);
}

/** The Worker's platform with a DecompressionStream that counts the bytes it hands out. */
function counting() {
  const counted = { inflated: 0 };
  class CountingDecompression {
    readonly writable: WritableStream<BufferSource>;
    readonly readable: {
      getReader(): { read(): Promise<ReadableStreamReadResult<Uint8Array>>; cancel(): Promise<void> };
    };
    constructor(format: "gzip") {
      const inner = new DecompressionStream(format);
      this.writable = inner.writable;
      this.readable = {
        getReader: () => {
          const reader = inner.readable.getReader();
          return {
            read: async () => {
              const next = await reader.read();
              counted.inflated += next.value?.length ?? 0;
              return next;
            },
            cancel: () => reader.cancel(),
          };
        },
      };
    }
  }
  const web = {
    crypto: globalThis.crypto,
    CompressionStream,
    DecompressionStream: CountingDecompression,
    TextEncoder,
    TextDecoder,
  } as unknown as WebGlobals;
  return { platform: webPlatform(web), counted };
}

describe("a decompression bomb", () => {
  it("of the review's size (200 MB in 204 KB sealed) is refused at upload", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    const blob = await bomb(link, 200);
    expect(blob.length).toBeGreaterThan(65_536);
    expect((await appCall(server, link, "PUT", "/v1/snapshot", { bytes: blob })).status).toBe(413);
  });

  it("that fits the upload (50 MB in 50 KB) inflates no further than about 2 MB, and the tools say they can't read it", async () => {
    const { platform: measured, counted } = counting();
    const server = testServer(db, undefined, { platform: measured });
    const link = await linkDevice(server);
    const blob = await bomb(link, 50);
    expect(blob.length).toBeLessThanOrEqual(65_536);
    expect((await appCall(server, link, "PUT", "/v1/snapshot", { bytes: blob })).status).toBe(200);
    const tokens = await connect(server, await newCode(server, link));
    counted.inflated = 0;
    const result = await toolText(server, tokens.access_token, "overview");
    expect(result.isError).toBe(true);
    expect(result.text).toContain("not_available");
    expect(counted.inflated).toBeGreaterThan(2 * MB);
    expect(counted.inflated).toBeLessThan(4 * MB);
  });

  it("stops the platform's gunzip past its cap, and inflates whole below it", async () => {
    const packed = new Uint8Array(gzipSync(Buffer.alloc(3 * MB, 0x61)));
    const { platform: measured, counted } = counting();
    expect(await measured.gunzip(packed, 2 * MB)).toBeNull();
    expect(counted.inflated).toBeLessThan(4 * MB);
    expect((await measured.gunzip(packed, 3 * MB))?.length).toBe(3 * MB);
  });

  it("the largest that fits 64 KB (64 MB of one byte, the re-review's): five tool calls, each stops at the cap", async () => {
    const { platform: measured, counted } = counting();
    const server = testServer(db, undefined, { platform: measured });
    const link = await linkDevice(server);
    const packed = gzipSync(Buffer.alloc(64 * MB, 0x7b), { level: 9 });
    const iv = new Uint8Array(randomBytes(12));
    const sealed = await platform.crypto.aesGcmEncrypt(
      link.key,
      iv,
      new Uint8Array(packed),
      new Uint8Array([...Buffer.from(link.id), 1]),
    );
    const blob = new Uint8Array([1, ...iv, ...sealed]);
    expect(blob.length).toBeLessThanOrEqual(65_536);
    expect((await appCall(server, link, "PUT", "/v1/snapshot", { bytes: blob })).status).toBe(200);
    const tokens = await connect(server, await newCode(server, link));
    for (let i = 0; i < 5; i++) {
      counted.inflated = 0;
      expect((await toolText(server, tokens.access_token, "overview")).text).toContain("not_available");
      expect(counted.inflated).toBeLessThan(4 * MB);
    }
  });
});
