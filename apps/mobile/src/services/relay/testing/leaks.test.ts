/**
 * The leak search the relay's tests rely on (`leaks.ts`) finds S and T in every form a log could hold them: before, a logged
 * object was searched as "[object Object]", bytes in no decimal form and an error without its cause, so logging the credential
 * or S itself went unseen; then a `Headers` object or a `Request` (whose headers sit behind internal slots and getters) and S as
 * a binary string still did.
 */
import { describe, expect, it } from "vitest";
import { base64url } from "@studium-autopilot/connector/client";
import { encodingsOf, holdsSecret, logText, tokenSecrets } from "./leaks";

const S = Uint8Array.from({ length: 32 }, (_, i) => (i * 37 + 11) % 256);
const T = base64url(Uint8Array.from({ length: 32 }, (_, i) => (i * 53 + 5) % 256));
const credential = { space: "space-1", slot: "slot-1", token: T, key: S };
const [hex, url, base64] = encodingsOf(S);

describe("the leak search", () => {
  it.each([
    ["the bytes", S],
    ["a copy at an offset", new Uint8Array([0, ...S, 0]).subarray(1, 33)],
    ["their buffer", S.slice().buffer],
    ["the credential, logged as an object", credential],
    ["an array of the numbers", Array.from(S)],
    ["deep in arrays and objects", [[{ deep: { er: [S] } }]]],
    ["a map's value", new Map([["key", S]])],
    ["a set", new Set([S])],
    ["an error's cause", new Error("relay refused", { cause: { credential } })],
    ["a cause's cause", new Error("sync", { cause: new Error("relay", { cause: S }) })],
    ["hex", `key=${hex}`],
    ["base64", base64],
    ["base64url", url],
    ["a decimal list with spaces, one a line", Array.from(S).join(",\n  ")],
    ["JSON of the bytes", JSON.stringify(S)],
    ["JSON of the numbers", JSON.stringify(Array.from(S))],
    ["a binary string, one character a byte", String.fromCharCode(...S)],
    ["a map's key inside an object key", new Map([[{ key: S }, 1]])],
  ])("finds S as %s", (_, logged) => {
    expect(holdsSecret(logText(["relay refused", logged]), S)).toBe(true);
  });

  it.each([
    ["the credential, logged as an object", credential],
    ["the Authorization header", { headers: { authorization: `Bearer space-1.slot-1.${T}` } }],
    ["an error's cause", new Error("relay refused", { cause: credential })],
    ["a Headers object", new Headers({ authorization: `Bearer space-1.slot-1.${T}` })],
    ["a Request's headers", new Request("https://mcp.studium-autopilot.de/v1/sync/files", { headers: { authorization: `Bearer space-1.slot-1.${T}` } })],
    ["URLSearchParams", new URLSearchParams({ token: T })],
  ])("finds T as %s", (_, logged) => {
    expect(tokenSecrets(T).some((secret) => holdsSecret(logText([logged]), secret))).toBe(true);
  });

  it("finds T's bytes too, and nothing in a log without either", () => {
    const tokenBytes = tokenSecrets(T)[1] as Uint8Array;
    expect(holdsSecret(logText([{ bytes: tokenBytes }]), tokenBytes)).toBe(true);
    const clean = logText(["relay refused", { status: 503, other: new Uint8Array(32).fill(3) }, new Error("x", { cause: "y" })]);
    expect([S, ...tokenSecrets(T)].some((secret) => holdsSecret(clean, secret))).toBe(false);
  });
});
