import { afterEach, describe, expect, it, vi } from "vitest";
import { openSnapshot, webPlatform, type WebGlobals } from "@studium-autopilot/connector";
import { openDeck, sealDeck, sealSnapshot, type DeckPayload } from "@studium-autopilot/connector/client";
import { agentSnapshot, berlinToUtc, type AgentSnapshot } from "@studium-autopilot/core";
import { deriveSpaceKeys, newJoinCode, openFile, openJoin, openLabel, openName, sealFile, sealJoin, sealLabel, sealName } from "@studium-autopilot/relay";
import AesModule from "../../../../node_modules/expo-crypto/build/aes/ExpoCryptoAES.js";
import { planData } from "../services/testing/planData";
import { openPlatform, relayPlatform, sealPlatform, sha256Bytes } from "./sealing";

/*
 * Node has no expo-crypto native half. Its JavaScript (`aesEncryptAsync`, which hands the nonce and the associated data over as
 * base64, and `SealedData.ciphertext({ includeTag })`) runs here as on the device, over its web half: WebCrypto. On iOS the same
 * JavaScript reaches CryptoKit's `AES.GCM.seal`, whose ciphertext and 16-byte tag are what WebCrypto returns as one (both follow
 * NIST SP 800-38D); that the device's bytes open is for the device test.
 */
vi.mock("expo", () => ({
  NativeModule: class {},
  registerWebModule: (Module: new () => object) => new Module(),
  CodedError: class extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
  UnavailabilityError: class extends Error {},
  requireNativeModule: () => {
    throw new Error("no native modules in Node");
  },
}));
vi.mock("../../../../node_modules/expo-crypto/build/aes/ExpoCryptoAES.js", async () => ({
  default: (await import("../../../../node_modules/expo-crypto/build/aes/ExpoCryptoAES.web.js")).default,
}));
vi.mock("../../../../node_modules/expo-crypto/build/ExpoCrypto.js", async () => ({
  default: (await import("../../../../node_modules/expo-crypto/build/ExpoCrypto.web.js")).default,
}));

const server = webPlatform(globalThis as unknown as WebGlobals);
const clock = { now: () => berlinToUtc("2026-11-23", 600) };

function snapshot(): AgentSnapshot {
  return agentSnapshot(
    { study: planData([]), timetable: { series: [], sessions: [] }, changes: [], todos: [], status: { lastRefreshAt: null, problem: null, uniLogin: "none" }, plan: null, cards: null, documents: null },
    clock,
  );
}

describe("sealing with expo-crypto", () => {
  it("seals a snapshot the server's own reader opens with K, and nothing else does", async () => {
    const key = sealPlatform.crypto.randomBytes(32);
    const built = snapshot();
    const sealed = await sealSnapshot(sealPlatform, key, "link-a", built);
    expect(await openSnapshot(server, key, "link-a", sealed)).toEqual({ kind: "ok", snapshot: JSON.parse(JSON.stringify(built)) });
    expect((await openSnapshot(server, key, "link-b", sealed)).kind).toBe("undecryptable");
    expect((await openSnapshot(server, new Uint8Array(32), "link-a", sealed)).kind).toBe("undecryptable");
  });

  it("puts ciphertext and tag after the version byte and a fresh 12-byte IV", async () => {
    const key = new Uint8Array(32).fill(7);
    const [one, two] = await Promise.all([sealSnapshot(sealPlatform, key, "link-a", snapshot()), sealSnapshot(sealPlatform, key, "link-a", snapshot())]);
    expect(one?.[0]).toBe(1);
    expect(one?.subarray(1, 13)).not.toEqual(two?.subarray(1, 13));
  });

  it("hashes as SHA-256", async () => {
    const hex = Array.from(await sha256Bytes(new TextEncoder().encode("abc")), (byte) => byte.toString(16).padStart(2, "0")).join("");
    expect(hex).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

const deck: DeckPayload = {
  v: 1,
  title: "Lagrange",
  module: "S100",
  chapters: ["Optimierung"],
  notes: [
    ["basic", "Was misst λ?", "Den Schattenpreis der Nebenbedingung", 0],
    ["cloze", "Im Optimum gilt {{c1::∇f = λ · ∇g}}.", "", null],
  ],
  lines: [[3, "mergedLine"]],
};

describe("opening a sent deck with expo-crypto and fflate", () => {
  it("opens what the server seals with WebCrypto and the web streams, and only for its link and deck id with K", async () => {
    const key = server.crypto.randomBytes(32);
    const sealed = await sealDeck(server, key, "link-a", "deck-1", deck);
    expect(await openDeck(openPlatform, key, "link-a", "deck-1", sealed)).toEqual({ kind: "ok", deck });
    expect((await openDeck(openPlatform, key, "link-b", "deck-1", sealed)).kind).toBe("undecryptable");
    expect((await openDeck(openPlatform, key, "link-a", "deck-2", sealed)).kind).toBe("undecryptable");
    expect((await openDeck(openPlatform, new Uint8Array(32).fill(9), "link-a", "deck-1", sealed)).kind).toBe("undecryptable");
    const changed = sealed.slice();
    changed[20] = (changed[20] ?? 0) ^ 1;
    expect((await openDeck(openPlatform, key, "link-a", "deck-1", changed)).kind).toBe("undecryptable");
  });

  it("refuses a sealed payload the reader doesn't take, and a blob that inflates past the cap", async () => {
    const key = server.crypto.randomBytes(32);
    const odd = await sealDeck(server, key, "link-a", "deck-1", { ...deck, notes: [["basic", "", "B", null]] });
    expect((await openDeck(openPlatform, key, "link-a", "deck-1", odd)).kind).toBe("invalid");
    const big = await server.gzip(new Uint8Array(400 * 1024).fill(32));
    expect(await openPlatform.gunzip(big, 256 * 1024)).toBeNull();
    expect((await openPlatform.gunzip(big, 400 * 1024))?.length).toBe(400 * 1024);
  });
});

/**
 * expo-crypto's decryption as it is before 58.0.9 on Android 9 and older (expo/expo#54151): Conscrypt counts the tag in its output
 * estimate, so the module returns the plaintext and the 16 bytes it reserved for the tag, never written, after it.
 */
function onAndroid9() {
  const decrypt = AesModule.decryptAsync.bind(AesModule) as (...args: unknown[]) => Promise<Uint8Array>;
  vi.spyOn(AesModule, "decryptAsync").mockImplementation(async (...args: unknown[]) => {
    const plaintext = await decrypt(...args);
    const reserved = new Uint8Array(plaintext.length + 16);
    reserved.set(plaintext);
    return reserved;
  });
}

describe("opening on Android 9 and older, whose expo-crypto returns 16 zero bytes behind the plaintext", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ["nothing", []],
    ["bytes", [1, 2, 3]],
    ["bytes ending in zeros of their own", [1, 2, 0, 0]],
    ["only zeros", Array<number>(32).fill(0)],
  ])("opens exactly what was sealed, %s, there and where the length is right", async (_, bytes) => {
    const key = new Uint8Array(32).fill(5);
    const iv = new Uint8Array(12).fill(6);
    const aad = new TextEncoder().encode("aad");
    const plaintext = Uint8Array.from(bytes);
    const sealed = await sealPlatform.crypto.aesGcmEncrypt(key, iv, plaintext, aad);
    expect(await openPlatform.crypto.aesGcmDecrypt(key, iv, sealed, aad)).toEqual(plaintext);
    onAndroid9();
    expect(await openPlatform.crypto.aesGcmDecrypt(key, iv, sealed, aad)).toEqual(plaintext);
    expect(await openPlatform.crypto.aesGcmDecrypt(key, iv, sealed, aad.subarray(1))).toBeNull();
  });

  it("joins a space, reads its names, labels and files, and opens a sent deck there", async () => {
    const derived = await deriveSpaceKeys(relayPlatform, new Uint8Array(32).fill(3));
    if (derived.kind !== "ok") throw new Error("a 32-byte S derives");
    const keys = derived.keys;
    const ref = { space: "space-1", device: "d0abc123def45", name: "state.json" };
    const slot = { space: ref.space, slot: "slot-1" };
    const text = '{"v":1,"rows":[]}';
    const file = await sealFile(relayPlatform, keys, ref, text);
    const name = await sealName(relayPlatform, keys, ref);
    const label = await sealLabel(relayPlatform, keys, slot, "Pixel");
    if (file.kind !== "sealed" || name.kind !== "sealed" || label.kind !== "sealed") throw new Error("sealed");
    const code = newJoinCode(relayPlatform);
    const payload = { space: ref.space, spaceKey: new Uint8Array(32).fill(3), slot: slot.slot, sealedLabel: label.sealedLabel };
    const join = await sealJoin(relayPlatform, code, payload);
    if (join.kind !== "sealed") throw new Error("sealed");
    const deckKey = server.crypto.randomBytes(32);
    const sealedDeck = await sealDeck(server, deckKey, "link-a", "deck-1", deck);
    onAndroid9();
    expect({
      join: await openJoin(relayPlatform, code, join.blob),
      name: await openName(relayPlatform, keys, ref.space, name.pathId, name.sealedName),
      label: await openLabel(relayPlatform, keys, slot, label.sealedLabel),
      file: await openFile(relayPlatform, keys, ref, file.bytes),
      deck: await openDeck(openPlatform, deckKey, "link-a", "deck-1", sealedDeck),
    }).toEqual({
      join: { kind: "ok", payload },
      name: { kind: "ok", device: ref.device, name: ref.name },
      label: { kind: "ok", label: "Pixel" },
      file: { kind: "ok", text },
      deck: { kind: "ok", deck },
    });
  });
});
