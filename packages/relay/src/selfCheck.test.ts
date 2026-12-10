import { describe, expect, it } from "vitest";
import { openFile, sealFile } from "./envelope";
import type { RelayCrypto, RelayPlatform } from "./platform";
import { checkPlatform } from "./selfCheck";
import { aadDropped, BROKEN_PLATFORMS, cesu8, constantRandom, cutToLength, tagSwapped, wrongPast, zerosAppended } from "./testing/brokenPlatforms";
import { FILE, TEXT, keysOf } from "./testing/fixtures";
import { webRelayPlatform as web } from "./testing/platforms";

/** `rows` to-dos whose titles gzip poorly: 400 seal to 6 KB, 6,000 to 94 KB. */
const longText = (rows: number) =>
  JSON.stringify({ v: 1, rows: Array.from({ length: rows }, (_, i) => ["todo", `t${i}`, { title: `Blatt ${i} ${Math.sin(i)}` }]) });

/** How `text` sealed by `platform` opens on itself and on WebCrypto: "ok" or the reason it doesn't. */
async function openedBy(platform: RelayPlatform, text: string) {
  const keys = await keysOf(web);
  const sealed = await sealFile(platform, keys, FILE, text);
  if (sealed.kind !== "sealed") throw new Error(sealed.kind);
  const verdict = async (on: RelayPlatform) => {
    const opened = await openFile(on, keys, FILE, sealed.bytes);
    return opened.kind === "ok" ? (opened.text === text ? "ok" : "differs") : opened.reason;
  };
  return { own: await verdict(platform), web: await verdict(web) };
}

describe("the platform's self-check", () => {
  it("passes WebCrypto and the web streams, the Worker's and the Windows app's platform, on every golden", async () => {
    expect(await checkPlatform(web)).toEqual({ kind: "ok" });
  });

  it("fails each platform whose AES-GCM or UTF-8 differs from the others', at the file, its first step that seals", async () => {
    const keys = await keysOf(web);
    for (const broken of [aadDropped, tagSwapped]) {
      // These pass a probe of their own: what they seal, they open.
      const platform = broken(web);
      const sealed = await sealFile(platform, keys, FILE, TEXT);
      expect(sealed.kind === "sealed" && (await openFile(platform, keys, FILE, sealed.bytes))).toEqual({ kind: "ok", text: TEXT });
    }
    for (const [name, broken, step] of BROKEN_PLATFORMS) expect(await checkPlatform(broken(web)), name).toEqual({ kind: "failed", step });
  });

  it("fails AES-GCM that is wrong only past one 4 KiB block or past 64 KiB, whose long files only it opens", async () => {
    for (const [limit, rows] of [
      [4_096, 400],
      [65_536, 6_000],
    ] as const) {
      const broken = wrongPast(limit)(web);
      expect(await openedBy(broken, TEXT)).toEqual({ own: "ok", web: "ok" });
      expect(await openedBy(broken, longText(rows))).toEqual({ own: "ok", web: "auth" });
      expect(await checkPlatform(broken), `past ${limit}`).toEqual({ kind: "failed", step: "file" });
    }
  });

  it("fails UTF-8 that is wrong only outside the BMP, whose to-do with an emoji no device opens", async () => {
    const broken = cesu8(web);
    expect(await openedBy(broken, TEXT)).toEqual({ own: "ok", web: "ok" });
    expect(await openedBy(broken, '{"title":"Klausur 📚"}')).toEqual({ own: "text", web: "text" });
    expect(await checkPlatform(broken)).toEqual({ kind: "failed", step: "file" });
  });

  it("fails random draws that repeat, or repeat one byte, before any key: one S for every space, one IV for every file", async () => {
    expect(await openedBy(constantRandom(web), TEXT)).toEqual({ own: "ok", web: "ok" });
    expect(await checkPlatform(constantRandom(web))).toEqual({ kind: "failed", step: "random" });
    let draws = 0;
    const oneByte: RelayPlatform = { ...web, crypto: { ...web.crypto, randomBytes: (length) => new Uint8Array(length).fill(++draws) } };
    expect(await checkPlatform(oneByte)).toEqual({ kind: "failed", step: "random" });
  });

  it("passes the 16-zero platform once its plaintext is cut to its length", async () => {
    expect(await checkPlatform(cutToLength(zerosAppended(web)))).toEqual({ kind: "ok" });
  });

  it("names each format's step: keys, name, label and join", async () => {
    const sha256: RelayCrypto["sha256"] = async (data) => (await web.crypto.sha256(data)).map((byte, i) => (i === 31 ? byte ^ 1 : byte));
    expect(await checkPlatform({ ...web, crypto: { ...web.crypto, sha256 } })).toEqual({ kind: "failed", step: "keys" });
    for (const step of ["name", "label", "join"] as const) {
      const only = aadDropped(web, (aad) => aad.startsWith(`studium-autopilot relay ${step} `));
      expect(await checkPlatform(only)).toEqual({ kind: "failed", step });
    }
  });

  it("fails a file whose own gzip or UTF-8 no other device reads, which no golden's bytes show", async () => {
    // A gzip whose own gunzip undoes it, but no other inflater: the bytes reversed.
    const reversed: RelayPlatform = {
      ...web,
      gzip: async (data) => (await web.gzip(data)).reverse(),
      gunzip: async (data, max) => web.gunzip(data[0] === 0x1f ? data : data.slice().reverse(), max),
    };
    expect(await checkPlatform(reversed)).toEqual({ kind: "failed", step: "file" });
    const latin1: RelayPlatform = { ...web, utf8Decode: (bytes) => String.fromCharCode(...bytes) };
    expect(await checkPlatform(latin1)).toEqual({ kind: "failed", step: "file" });
  });

  it("fails a platform that throws, at the step it threw in, and answers the step alone", async () => {
    const throwing: RelayPlatform = { ...web, crypto: { ...web.crypto, aesGcmDecrypt: () => Promise.reject(new Error("native AES failed")) } };
    const check = await checkPlatform(throwing);
    expect(check).toEqual({ kind: "failed", step: "file" });
    expect(Object.keys(check).sort()).toEqual(["kind", "step"]);
  });

  it("fails a platform that opens a flipped tag or another place's file, at the file", async () => {
    // Opens whatever it sealed under the same IV, whatever the tag or the associated data say.
    const sealedBy = new Map<string, Uint8Array>();
    const unverified: RelayPlatform = {
      ...web,
      crypto: {
        ...web.crypto,
        aesGcmEncrypt: async (key, iv, plain, aad) => {
          sealedBy.set(iv.join(","), plain.slice());
          return web.crypto.aesGcmEncrypt(key, iv, plain, aad);
        },
        aesGcmDecrypt: async (key, iv, data, aad) => (await web.crypto.aesGcmDecrypt(key, iv, data, aad)) ?? sealedBy.get(iv.join(",")) ?? null,
      },
    };
    expect(await openedBy(unverified, TEXT)).toEqual({ own: "ok", web: "ok" });
    expect(await checkPlatform(unverified)).toEqual({ kind: "failed", step: "file" });
  });

  it("fails a gunzip that runs past its limit, and IVs drawn the same every time", async () => {
    expect(await checkPlatform({ ...web, gunzip: (data) => web.gunzip(data, Number.MAX_SAFE_INTEGER) })).toEqual({ kind: "failed", step: "file" });
    const sameIv: RelayPlatform = { ...web, crypto: { ...web.crypto, randomBytes: (length) => (length === 12 ? new Uint8Array(12).fill(7) : web.crypto.randomBytes(length)) } };
    expect(await checkPlatform(sameIv)).toEqual({ kind: "failed", step: "random" });
  });
});
