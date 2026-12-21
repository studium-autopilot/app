/** Shared crypto keys, JWT verification, and mock fetch harness for APNs/FCM push tests. */
/**
 * The push senders (docs/connector.md › Files › Push) against stubs of Apple's and Google's servers, never the real ones: what each
 * request carries (the prompt to tap, the request's id and who asks, nothing of the document), its signed credentials, the tokens kept and made again, the
 * answers that forget an address, the hosts allowed, and a service without its secrets.
 */

import { Buffer } from "node:buffer";
import type { Alert } from "@studium-autopilot/connector";
import { filePusher, type PushEnv } from "./pusher";

export const REQUEST = "AAAAAAAAAAAAAAAAAAAAAA";
export const START = Date.UTC(2026, 11, 10, 12);
/** A request a Claude connection asked for, as the access hands it over. */
export const WAKE = {
  id: REQUEST,
  assistant: { kind: "web", host: "claude.ai" },
  expiresAt: START + 3_600_000,
} as const;
export const APNS = { kind: "apns", token: "ab".repeat(32), sandbox: false } as const;
export const FCM = { kind: "fcm", token: `fcm-token-${"x".repeat(40)}` } as const;
export const ES256 = { name: "ECDSA", hash: "SHA-256" };
export const RS256 = { name: "RSASSA-PKCS1-v1_5" };

export async function keyPair(
  algorithm: EcKeyGenParams | RsaHashedKeyGenParams,
): Promise<{ pem: string; publicKey: CryptoKey }> {
  const pair = (await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"])) as CryptoKeyPair;
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64");
  return {
    pem: `-----BEGIN PRIVATE KEY-----\n${der.replace(/.{64}/g, "$&\n")}\n-----END PRIVATE KEY-----\n`,
    publicKey: pair.publicKey,
  };
}
/** A 384-bit RSA key made for the tests: it imports as RS256's but can't sign (PKCS#1 v1.5 with SHA-256 needs 496 bits). */
export const SHORT_RSA_DER =
  "MIIBCwIBADANBgkqhkiG9w0BAQEFAASB9jCB8wIBAAIxANhi007+P28xwdNogqJ8qqEucw5n7GZlnAj7hVmNihE1OdVZWAZduGPJvldqnmXb2QIDAQABAjAcW89Pwfh0TTQWzdKZEveVyi2gDLSpstUjchT/N32ld2bjgVE9Z0LlaUjcQkxWt4ECGQDcnjMsjXyY9ToJhcpZSARdgOnJhriHVHECGQD7FuCT7yCL65RKUKesxZOx/Sz4noXGkekCGQCjwDizpQEKd1pwnwGmazHyRTFCB+EHccECGQCou4n1v+eGP6yqeCMF1sxW+wUimhzaASkCGBOxcPwZQrV7PlWHp5zCsWQYzNrOiVH3Zg==";
export const SHORT_RSA = `-----BEGIN PRIVATE KEY-----\n${SHORT_RSA_DER}\n-----END PRIVATE KEY-----\n`;
export const ec = () => keyPair({ name: "ECDSA", namedCurve: "P-256" });
export const rsa = () =>
  keyPair({
    name: "RSASSA-PKCS1-v1_5",
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: "SHA-256",
  });

export interface Asked {
  url: string;
  headers: Record<string, string>;
  body: string;
  redirect: RequestRedirect | undefined;
}

/** The outside world: `answer` gives each response, every request is kept. */
export function outside(answer: (asked: Asked) => Response | Promise<Response>) {
  const asked: Asked[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const one = {
      url: String(input),
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: String(init?.body ?? ""),
      redirect: init?.redirect,
    };
    asked.push(one);
    return answer(one);
  }) as typeof fetch;
  return { asked, fetcher };
}

export const claimsOf = (jwt: string) =>
  jwt
    .split(".")
    .slice(0, 2)
    .map((part) => JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>);
export const verifies = (jwt: string, key: CryptoKey, algorithm: AlgorithmIdentifier | EcdsaParams) => {
  const [header, claims, signature] = jwt.split(".");
  return crypto.subtle.verify(
    algorithm,
    key,
    Buffer.from(signature ?? "", "base64url"),
    new TextEncoder().encode(`${header}.${claims}`),
  );
};

export function world(
  env: PushEnv,
  answer: (asked: Asked) => Response | Promise<Response> = () => new Response(null, { status: 200 }),
) {
  const clock = { now: START };
  const alerts: Alert[] = [];
  const stub = outside(answer);
  const pusher = filePusher(env, { fetch: stub.fetcher, now: () => clock.now, alert: (alert) => alerts.push(alert) });
  return { pusher, asked: stub.asked, alerts, clock };
}

export const apnsEnv = async () => {
  const key = await ec();
  return {
    env: { APNS_KEY: key.pem, APNS_KEY_ID: "KEY1234567", APNS_APP_ID: "TEAM123456.io.example.app" },
    publicKey: key.publicKey,
  };
};
export const fcmEnv = async () => {
  const key = await rsa();
  const account = {
    type: "service_account",
    project_id: "example-app-1",
    client_email: "push@example-app-1.iam.gserviceaccount.com",
    private_key: key.pem,
  };
  return { env: { FCM_SERVICE_ACCOUNT: JSON.stringify(account) }, publicKey: key.publicKey };
};
