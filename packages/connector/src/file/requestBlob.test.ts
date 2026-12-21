import { describe, expect, it } from "vitest";
import { nodePlatform } from "../testing";
import {
  fileRequestId,
  MAX_SEALED_REQUEST_BYTES,
  openFileRequest,
  pagesText,
  readFileRequest,
  sealFileRequest,
  type FileRequest,
} from "./requestBlob";
import { counting, FILE_KEY, FILE_LINK, FILE_REQUEST, hex } from "./testing";

const platform = nodePlatform();
const REQUEST: FileRequest = { document: "5310412", pages: [5, 7] };

describe("a sealed file request", () => {
  it("golden: version, IV and AES-256-GCM over the JSON, byte for byte", async () => {
    const blob = await sealFileRequest(counting(0x40), FILE_KEY, FILE_LINK, FILE_REQUEST, REQUEST);
    const json = '{"document":"5310412","pages":[5,7]}';
    expect(blob.length).toBe(1 + 12 + json.length + 16);
    expect(hex(blob.subarray(0, 13))).toBe("01404142434445464748494a4b");
    const plain = await platform.crypto.aesGcmDecrypt(
      FILE_KEY,
      blob.subarray(1, 13),
      blob.subarray(13),
      platform.utf8Encode(`studium-autopilot file request v1\n${FILE_LINK}\n${FILE_REQUEST}`),
    );
    expect(plain && new TextDecoder().decode(plain)).toBe(json);
  });

  it("opens for its link and request, and for nothing else", async () => {
    const blob = await sealFileRequest(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, REQUEST);
    expect(await openFileRequest(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, blob)).toEqual({
      kind: "ok",
      request: REQUEST,
    });
    expect((await openFileRequest(platform, FILE_KEY, "link-cccccccccccccccccc", FILE_REQUEST, blob)).kind).toBe(
      "undecryptable",
    );
    expect((await openFileRequest(platform, FILE_KEY, FILE_LINK, "file-dddddddddddddddddd", blob)).kind).toBe(
      "undecryptable",
    );
    expect((await openFileRequest(platform, new Uint8Array(32).fill(6), FILE_LINK, FILE_REQUEST, blob)).kind).toBe(
      "undecryptable",
    );
  });

  it("stays within its cap at its largest: the longest id, every character escaped, the widest range", async () => {
    const largest: FileRequest = { document: "\u0001".repeat(100), pages: [9_999, 9_999] };
    const blob = await sealFileRequest(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, largest);
    expect(blob.length).toBeLessThanOrEqual(MAX_SEALED_REQUEST_BYTES);
    expect(await openFileRequest(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, blob)).toEqual({
      kind: "ok",
      request: largest,
    });
  });

  it("reads only a document id of 1 to 100 characters and pages from 1 to 9,999 in order", () => {
    expect(readFileRequest({ document: "f42", pages: null })).toEqual({ document: "f42", pages: null });
    for (const wrong of [
      { document: "", pages: null },
      { document: "x".repeat(101), pages: null },
      { document: "1", pages: [7, 5] },
      { document: "1", pages: [0, 3] },
      { document: "1", pages: [1, 10_000] },
      { document: "1", pages: [1.5, 2] },
      { document: "1" },
      null,
    ]) {
      expect(readFileRequest(wrong), JSON.stringify(wrong)).toBeNull();
    }
  });

  it("writes a range as 5-7, one page as 5", () => {
    expect([pagesText([5, 7]), pagesText([5, 5])]).toEqual(["5-7", "5"]);
  });
});

describe("a request's id", () => {
  it("is the same for the same link, document and pages under K, and another for anything else", async () => {
    const id = await fileRequestId(platform, FILE_KEY, FILE_LINK, REQUEST);
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(await fileRequestId(platform, FILE_KEY, FILE_LINK, { ...REQUEST })).toBe(id);
    const others = await Promise.all([
      fileRequestId(platform, FILE_KEY, FILE_LINK, { ...REQUEST, pages: null }),
      fileRequestId(platform, FILE_KEY, FILE_LINK, { ...REQUEST, pages: [5, 6] }),
      fileRequestId(platform, FILE_KEY, FILE_LINK, { ...REQUEST, document: "5310413" }),
      fileRequestId(platform, FILE_KEY, "link-cccccccccccccccccc", REQUEST),
      fileRequestId(platform, new Uint8Array(32).fill(6), FILE_LINK, REQUEST),
    ]);
    expect(new Set([id, ...others]).size).toBe(6);
  });
});
