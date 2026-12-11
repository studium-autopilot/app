/**
 * The push senders (docs/connector.md › Files › Push) against stubs of Apple's and Google's servers, never the real ones: what each
 * request carries (the prompt to tap, the request's id and who asks, nothing of the document), its signed credentials, the tokens kept and made again, the
 * answers that forget an address, the hosts allowed, and a service without its secrets.
 */
import { describe, expect, it } from "vitest";
import type { Alert } from "@studium-autopilot/connector";
import { filePusher, type PushEnv } from "./pusher";
import { pushFetch } from "./pushFetch";

const REQUEST = "AAAAAAAAAAAAAAAAAAAAAA";
const START = Date.UTC(2026, 11, 10, 12);
/** A request a Claude connection asked for, as the access hands it over. */
const WAKE = { id: REQUEST, assistant: { kind: "web", host: "claude.ai" }, expiresAt: START + 3_600_000 } as const;
const APNS = { kind: "apns", token: "ab".repeat(32), sandbox: false } as const;
const FCM = { kind: "fcm", token: `fcm-token-${"x".repeat(40)}` } as const;
const ES256 = { name: "ECDSA", hash: "SHA-256" };
const RS256 = { name: "RSASSA-PKCS1-v1_5" };

async function keyPair(algorithm: EcKeyGenParams | RsaHashedKeyGenParams): Promise<{ pem: string; publicKey: CryptoKey }> {
  const pair = (await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"])) as CryptoKeyPair;
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64");
  return { pem: `-----BEGIN PRIVATE KEY-----\n${der.replace(/.{64}/g, "$&\n")}\n-----END PRIVATE KEY-----\n`, publicKey: pair.publicKey };
}
/** A 384-bit RSA key made for the tests: it imports as RS256's but can't sign (PKCS#1 v1.5 with SHA-256 needs 496 bits). */
const SHORT_RSA_DER = "MIIBCwIBADANBgkqhkiG9w0BAQEFAASB9jCB8wIBAAIxANhi007+P28xwdNogqJ8qqEucw5n7GZlnAj7hVmNihE1OdVZWAZduGPJvldqnmXb2QIDAQABAjAcW89Pwfh0TTQWzdKZEveVyi2gDLSpstUjchT/N32ld2bjgVE9Z0LlaUjcQkxWt4ECGQDcnjMsjXyY9ToJhcpZSARdgOnJhriHVHECGQD7FuCT7yCL65RKUKesxZOx/Sz4noXGkekCGQCjwDizpQEKd1pwnwGmazHyRTFCB+EHccECGQCou4n1v+eGP6yqeCMF1sxW+wUimhzaASkCGBOxcPwZQrV7PlWHp5zCsWQYzNrOiVH3Zg==";
const SHORT_RSA = `-----BEGIN PRIVATE KEY-----\n${SHORT_RSA_DER}\n-----END PRIVATE KEY-----\n`;
const ec = () => keyPair({ name: "ECDSA", namedCurve: "P-256" });
const rsa = () => keyPair({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" });

interface Asked {
  url: string;
  headers: Record<string, string>;
  body: string;
  redirect: RequestRedirect | undefined;
}

/** The outside world: `answer` gives each response, every request is kept. */
function outside(answer: (asked: Asked) => Response | Promise<Response>) {
  const asked: Asked[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const one = { url: String(input), headers: Object.fromEntries(new Headers(init?.headers).entries()), body: String(init?.body ?? ""), redirect: init?.redirect };
    asked.push(one);
    return answer(one);
  }) as typeof fetch;
  return { asked, fetcher };
}

const claimsOf = (jwt: string) => jwt.split(".").slice(0, 2).map((part) => JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>);
const verifies = (jwt: string, key: CryptoKey, algorithm: AlgorithmIdentifier | EcdsaParams) => {
  const [header, claims, signature] = jwt.split(".");
  return crypto.subtle.verify(algorithm, key, Buffer.from(signature ?? "", "base64url"), new TextEncoder().encode(`${header}.${claims}`));
};

function world(env: PushEnv, answer: (asked: Asked) => Response | Promise<Response> = () => new Response(null, { status: 200 })) {
  const clock = { now: START };
  const alerts: Alert[] = [];
  const stub = outside(answer);
  const pusher = filePusher(env, { fetch: stub.fetcher, now: () => clock.now, alert: (alert) => alerts.push(alert) });
  return { pusher, asked: stub.asked, alerts, clock };
}

const apnsEnv = async () => {
  const key = await ec();
  return { env: { APNS_KEY: key.pem, APNS_KEY_ID: "KEY1234567", APNS_APP_ID: "TEAM123456.io.example.app" }, publicKey: key.publicKey };
};
const fcmEnv = async () => {
  const key = await rsa();
  const account = { type: "service_account", project_id: "example-app-1", client_email: "push@example-app-1.iam.gserviceaccount.com", private_key: key.pem };
  return { env: { FCM_SERVICE_ACCOUNT: JSON.stringify(account) }, publicKey: key.publicKey };
};

describe("APNs", () => {
  it("an alert push to the device's environment: the prompt to tap with who asks, the request's id and the assistant's name only, under an ES256 token", async () => {
    const { env, publicKey } = await apnsEnv();
    const { pusher, asked, alerts, clock } = world(env);
    expect(await pusher.push(APNS, WAKE)).toBe("sent");
    expect(await pusher.push({ ...APNS, sandbox: true }, WAKE)).toBe("sent");
    const [first, second] = asked;
    expect([first?.url, second?.url]).toEqual([`https://api.push.apple.com/3/device/${APNS.token}`, `https://api.sandbox.push.apple.com/3/device/${APNS.token}`]);
    expect(first?.headers).toMatchObject({ "apns-topic": "io.example.app", "apns-push-type": "alert", "apns-priority": "10", "apns-expiration": `${clock.now / 1000 + 3_600}` });
    expect(JSON.parse(first?.body ?? "")).toEqual({
      aps: { alert: { body: "claude.ai möchte eine Unterlage, tippen zum Senden" }, "mutable-content": 1, "interruption-level": "active", category: "CONNECTOR_FILE_REQUEST" },
      request: REQUEST,
      assistant: "claude.ai",
    });
    expect(first?.redirect).toBe("manual");
    const jwt = (first?.headers.authorization ?? "").replace(/^bearer /, "");
    expect(claimsOf(jwt)).toEqual([{ alg: "ES256", kid: "KEY1234567" }, { iss: "TEAM123456", iat: clock.now / 1000 }]);
    expect(await verifies(jwt, publicKey, ES256)).toBe(true);
    // One provider token for 50 minutes, then a new one.
    expect(second?.headers.authorization).toBe(first?.headers.authorization);
    clock.now += 50 * 60_000;
    await pusher.push(APNS, WAKE);
    expect(asked[2]?.headers.authorization).not.toBe(first?.headers.authorization);
    expect(alerts).toEqual([]);
  });

  it("names who asks as the app does: a program by its publisher, a registered one without the host it gave itself", async () => {
    const { env } = await apnsEnv();
    const { pusher, asked } = world(env);
    await pusher.push(APNS, { id: REQUEST, assistant: { kind: "local", host: "claude.ai" }, expiresAt: START + 3_600_000 });
    await pusher.push(APNS, { id: REQUEST, assistant: { kind: "registered", host: "kapitel-3-folien.example" }, expiresAt: START + 3_600_000 });
    expect(asked.map((one) => (JSON.parse(one.body) as { aps: { alert: { body: string } } }).aps.alert.body)).toEqual([
      "Das Programm von claude.ai möchte eine Unterlage, tippen zum Senden",
      "Ein unbekanntes Programm möchte eine Unterlage, tippen zum Senden",
    ]);
    expect(asked.map((one) => one.body).join("")).not.toContain("kapitel");
  });

  it("forgets an address Apple calls gone, not one refused for the Worker's topic, and makes a new token after Apple refused one", async () => {
    const { env } = await apnsEnv();
    const answers = [
      new Response(JSON.stringify({ reason: "Unregistered" }), { status: 410 }),
      new Response(JSON.stringify({ reason: "BadDeviceToken" }), { status: 400 }),
      new Response(JSON.stringify({ reason: "DeviceTokenNotForTopic" }), { status: 400 }),
      new Response(JSON.stringify({ reason: "PayloadTooLarge" }), { status: 413 }),
      new Response(JSON.stringify({ reason: "ExpiredProviderToken" }), { status: 403 }),
      new Response(null, { status: 200 }),
      new Response("not json", { status: 503 }),
    ];
    const { pusher, asked } = world(env, () => answers.shift() ?? new Response(null, { status: 500 }));
    const results = [];
    for (let i = 0; i < 7; i++) results.push(await pusher.push(APNS, WAKE));
    expect(results).toEqual(["gone", "gone", "failed", "failed", "failed", "sent", "failed"]);
    expect(asked[5]?.headers.authorization).not.toBe(asked[4]?.headers.authorization);
  });

  it("bounds delivery expiration to the request's remaining lifetime on a late retry (APNs and FCM)", async () => {
    const apns = world((await apnsEnv()).env);
    apns.clock.now = START + 45 * 60_000;
    expect(await apns.pusher.push(APNS, WAKE)).toBe("sent");
    expect(apns.asked[0]?.headers["apns-expiration"]).toBe(`${apns.clock.now / 1000 + 900}`);
    // Rounded down: 250 ms short of a second is no second.
    apns.clock.now = START + 60 * 60_000 - 1_750;
    expect(await apns.pusher.push(APNS, WAKE)).toBe("sent");
    expect(apns.asked[1]?.headers["apns-expiration"]).toBe(`${Math.floor(apns.clock.now / 1000) + 1}`);
    // Ran out: nothing goes to Apple, and the call answers as for a failed push.
    apns.clock.now = START + 60 * 60_000 - 250;
    expect(await apns.pusher.push(APNS, WAKE)).toBe("failed");
    expect(apns.asked).toHaveLength(2);

    const fcm = world((await fcmEnv()).env, (one) => (one.url.includes("oauth2") ? Response.json({ access_token: "access-1", expires_in: 3_600 }) : Response.json({})));
    fcm.clock.now = START + 45 * 60_000;
    expect(await fcm.pusher.push(FCM, WAKE)).toBe("sent");
    expect(JSON.parse(fcm.asked[1]?.body ?? "").message.android.ttl).toBe("900s");
    fcm.clock.now = START + 60 * 60_000 - 1_750;
    expect(await fcm.pusher.push(FCM, WAKE)).toBe("sent");
    expect(JSON.parse(fcm.asked[2]?.body ?? "").message.android.ttl).toBe("1s");
    fcm.clock.now = START + 60 * 60_000 - 250;
    expect(await fcm.pusher.push(FCM, WAKE)).toBe("failed");
    expect(fcm.asked).toHaveLength(3);
  });
});

describe("FCM", () => {
  it("a high-priority data message with the request's id and who asks only, under an access token of the service account kept until it runs out", async () => {
    const { env, publicKey } = await fcmEnv();
    let tokens = 0;
    const { pusher, asked, clock } = world(env, (one) =>
      one.url === "https://oauth2.googleapis.com/token" ? Response.json({ access_token: `access-${++tokens}`, expires_in: 3_600, token_type: "Bearer" }) : Response.json({ name: "projects/example-app-1/messages/1" }),
    );
    expect(await pusher.push(FCM, WAKE)).toBe("sent");
    expect(await pusher.push(FCM, WAKE)).toBe("sent");
    const [exchange, send] = asked;
    const form = new URLSearchParams(exchange?.body);
    expect(form.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
    const assertion = form.get("assertion") ?? "";
    expect(claimsOf(assertion)).toEqual([
      { alg: "RS256", typ: "JWT" },
      { iss: "push@example-app-1.iam.gserviceaccount.com", scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: clock.now / 1000, exp: clock.now / 1000 + 3_600 },
    ]);
    expect(await verifies(assertion, publicKey, RS256)).toBe(true);
    expect(send?.url).toBe("https://fcm.googleapis.com/v1/projects/example-app-1/messages:send");
    expect(send?.headers.authorization).toBe("Bearer access-1");
    expect(JSON.parse(send?.body ?? "")).toEqual({ message: { token: FCM.token, data: { request: REQUEST, assistant: "claude.ai" }, android: { priority: "HIGH", ttl: "3600s" } } });
    // The second push reused the token; 55 minutes on, a new one is taken.
    expect(asked.map((one) => one.url.includes("oauth2"))).toEqual([true, false, false]);
    clock.now += 55 * 60_000;
    await pusher.push(FCM, WAKE);
    expect(asked.at(-1)?.headers.authorization).toBe("Bearer access-2");
  });

  it("forgets an address Google calls unregistered, not on a bare 404; a refused access token is taken again; a token endpoint that fails sends nothing", async () => {
    const { env } = await fcmEnv();
    const sends = [
      Response.json({ error: { status: "NOT_FOUND", details: [{ "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode: "UNREGISTERED" }] } }, { status: 404 }),
      Response.json({ error: { status: "INVALID_ARGUMENT", details: [{ errorCode: "UNREGISTERED" }] } }, { status: 400 }),
      Response.json({ error: { status: "NOT_FOUND", message: "Requested entity was not found." } }, { status: 404 }),
      Response.json({ error: { status: "INVALID_ARGUMENT" } }, { status: 400 }),
      Response.json({ error: { status: "UNAUTHENTICATED" } }, { status: 401 }),
      Response.json({}),
    ];
    let tokens = 0;
    const { pusher, asked } = world(env, (one) =>
      one.url.includes("oauth2") ? Response.json({ access_token: `access-${++tokens}`, expires_in: 3_600 }) : (sends.shift() ?? new Response(null, { status: 500 })),
    );
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await pusher.push(FCM, WAKE));
    expect(results).toEqual(["gone", "gone", "failed", "failed", "failed", "sent"]);
    expect(asked.at(-1)?.headers.authorization).toBe("Bearer access-2");
    const down = world(env, () => new Response(null, { status: 500 }));
    expect(await down.pusher.push(FCM, WAKE)).toBe("failed");
    expect(down.asked.map((one) => one.url)).toEqual(["https://oauth2.googleapis.com/token"]);
  });
});

describe("pushes at once", () => {
  it("share one provider token and one access token: one signing for APNs, one token request for FCM", async () => {
    const apns = world((await apnsEnv()).env);
    expect(await Promise.all(Array.from({ length: 5 }, () => apns.pusher.push(APNS, WAKE)))).toEqual(Array(5).fill("sent"));
    expect(new Set(apns.asked.map((one) => one.headers.authorization)).size).toBe(1);
    const fcm = world((await fcmEnv()).env, (one) => (one.url.includes("oauth2") ? Response.json({ access_token: "access-1", expires_in: 3_600 }) : Response.json({})));
    expect(await Promise.all(Array.from({ length: 5 }, () => fcm.pusher.push(FCM, WAKE)))).toEqual(Array(5).fill("sent"));
    expect(fcm.asked.filter((one) => one.url.includes("oauth2"))).toHaveLength(1);
  });
});

describe("only Apple's and Google's hosts", () => {
  it("refuses any other host, plain HTTP, another port or a user before a request goes; a redirect, an error or a timeout is no answer", async () => {
    const stub = outside(() => new Response(null, { status: 302, headers: { location: "https://elsewhere.example/" } }));
    const send = pushFetch(stub.fetcher);
    const init = { method: "POST" as const, headers: {}, body: "{}" };
    for (const url of ["https://elsewhere.example/3/device/ab", "http://api.push.apple.com/3/device/ab", "https://api.push.apple.com:8443/3/device/ab", "https://u@fcm.googleapis.com/v1", "https://api.push.apple.com.elsewhere.example/", "not a url"]) {
      expect(await send(url, init), url).toBeNull();
    }
    expect(stub.asked).toEqual([]);
    expect(await send("https://api.push.apple.com/3/device/ab", init)).toBeNull();
    expect(stub.asked).toHaveLength(1);
    const failing = pushFetch((async () => Promise.reject(new Error("timed out"))) as typeof fetch);
    expect(await failing("https://fcm.googleapis.com/v1/projects/x/messages:send", init)).toBeNull();
  });
});

describe("without the secrets", () => {
  it("pushes nothing, answers off and raises the service's alert", async () => {
    const { env: apns } = await apnsEnv();
    const { env: fcm } = await fcmEnv();
    const { pem: rsaPem } = await rsa();
    for (const [label, env, target, alert] of [
      ["no APNs secrets", {}, APNS, "apns_unset"],
      ["no key id", { ...apns, APNS_KEY_ID: "" }, APNS, "apns_unset"],
      ["no App ID", { ...apns, APNS_APP_ID: "io.example.app" }, APNS, "apns_unset"],
      ["an RSA key for APNs", { ...apns, APNS_KEY: rsaPem }, APNS, "apns_unset"],
      ["no service account", {}, FCM, "fcm_unset"],
      ["a service account that isn't JSON", { FCM_SERVICE_ACCOUNT: "{" }, FCM, "fcm_unset"],
      ["an EC key for FCM", { FCM_SERVICE_ACCOUNT: JSON.stringify({ ...JSON.parse(fcm.FCM_SERVICE_ACCOUNT), private_key: apns.APNS_KEY }) }, FCM, "fcm_unset"],
      ["an RSA key too short to sign", { FCM_SERVICE_ACCOUNT: JSON.stringify({ ...JSON.parse(fcm.FCM_SERVICE_ACCOUNT), private_key: SHORT_RSA }) }, FCM, "fcm_unset"],
    ] as const) {
      const { pusher, asked, alerts } = world(env as PushEnv);
      expect(await pusher.push(target, WAKE), label).toBe("off");
      expect([asked, alerts], label).toEqual([[], [{ alert }]]);
    }
  });
});
