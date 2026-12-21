import { describe, expect, it } from "vitest";

import { pushFetch } from "./pushFetch";
import type { PushEnv } from "./pusher";
import {
  APNS,
  FCM,
  REQUEST,
  RS256,
  SHORT_RSA,
  WAKE,
  apnsEnv,
  claimsOf,
  fcmEnv,
  outside,
  rsa,
  verifies,
  world,
} from "./testing";

describe("FCM", () => {
  it("a high-priority data message with the request's id and who asks only, under an access token of the service account kept until it runs out", async () => {
    const { env, publicKey } = await fcmEnv();
    let tokens = 0;
    const { pusher, asked, clock } = world(env, (one) =>
      one.url === "https://oauth2.googleapis.com/token"
        ? Response.json({ access_token: `access-${++tokens}`, expires_in: 3_600, token_type: "Bearer" })
        : Response.json({ name: "projects/example-app-1/messages/1" }),
    );
    expect(await pusher.push(FCM, WAKE)).toBe("sent");
    expect(await pusher.push(FCM, WAKE)).toBe("sent");
    const [exchange, send] = asked;
    const form = new URLSearchParams(exchange?.body);
    expect(form.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
    const assertion = form.get("assertion") ?? "";
    expect(claimsOf(assertion)).toEqual([
      { alg: "RS256", typ: "JWT" },
      {
        iss: "push@example-app-1.iam.gserviceaccount.com",
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: "https://oauth2.googleapis.com/token",
        iat: clock.now / 1000,
        exp: clock.now / 1000 + 3_600,
      },
    ]);
    expect(await verifies(assertion, publicKey, RS256)).toBe(true);
    expect(send?.url).toBe("https://fcm.googleapis.com/v1/projects/example-app-1/messages:send");
    expect(send?.headers.authorization).toBe("Bearer access-1");
    expect(JSON.parse(send?.body ?? "")).toEqual({
      message: {
        token: FCM.token,
        data: { request: REQUEST, assistant: "claude.ai" },
        android: { priority: "HIGH", ttl: "3600s" },
      },
    });
    // The second push reused the token; 55 minutes on, a new one is taken.
    expect(asked.map((one) => one.url.includes("oauth2"))).toEqual([true, false, false]);
    clock.now += 55 * 60_000;
    await pusher.push(FCM, WAKE);
    expect(asked.at(-1)?.headers.authorization).toBe("Bearer access-2");
  });

  it("forgets an address Google calls unregistered, not on a bare 404; a refused access token is taken again; a token endpoint that fails sends nothing", async () => {
    const { env } = await fcmEnv();
    const sends = [
      Response.json(
        {
          error: {
            status: "NOT_FOUND",
            details: [{ "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode: "UNREGISTERED" }],
          },
        },
        { status: 404 },
      ),
      Response.json(
        { error: { status: "INVALID_ARGUMENT", details: [{ errorCode: "UNREGISTERED" }] } },
        { status: 400 },
      ),
      Response.json({ error: { status: "NOT_FOUND", message: "Requested entity was not found." } }, { status: 404 }),
      Response.json({ error: { status: "INVALID_ARGUMENT" } }, { status: 400 }),
      Response.json({ error: { status: "UNAUTHENTICATED" } }, { status: 401 }),
      Response.json({}),
    ];
    let tokens = 0;
    const { pusher, asked } = world(env, (one) =>
      one.url.includes("oauth2")
        ? Response.json({ access_token: `access-${++tokens}`, expires_in: 3_600 })
        : (sends.shift() ?? new Response(null, { status: 500 })),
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
    expect(await Promise.all(Array.from({ length: 5 }, () => apns.pusher.push(APNS, WAKE)))).toEqual(
      Array(5).fill("sent"),
    );
    expect(new Set(apns.asked.map((one) => one.headers.authorization)).size).toBe(1);
    const fcm = world((await fcmEnv()).env, (one) =>
      one.url.includes("oauth2") ? Response.json({ access_token: "access-1", expires_in: 3_600 }) : Response.json({}),
    );
    expect(await Promise.all(Array.from({ length: 5 }, () => fcm.pusher.push(FCM, WAKE)))).toEqual(
      Array(5).fill("sent"),
    );
    expect(fcm.asked.filter((one) => one.url.includes("oauth2"))).toHaveLength(1);
  });
});

describe("only Apple's and Google's hosts", () => {
  it("refuses any other host, plain HTTP, another port or a user before a request goes; a redirect, an error or a timeout is no answer", async () => {
    const stub = outside(
      () => new Response(null, { status: 302, headers: { location: "https://elsewhere.example/" } }),
    );
    const send = pushFetch(stub.fetcher);
    const init = { method: "POST" as const, headers: {}, body: "{}" };
    for (const url of [
      "https://elsewhere.example/3/device/ab",
      "http://api.push.apple.com/3/device/ab",
      "https://api.push.apple.com:8443/3/device/ab",
      "https://u@fcm.googleapis.com/v1",
      "https://api.push.apple.com.elsewhere.example/",
      "not a url",
    ]) {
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
      [
        "an EC key for FCM",
        { FCM_SERVICE_ACCOUNT: JSON.stringify({ ...JSON.parse(fcm.FCM_SERVICE_ACCOUNT), private_key: apns.APNS_KEY }) },
        FCM,
        "fcm_unset",
      ],
      [
        "an RSA key too short to sign",
        { FCM_SERVICE_ACCOUNT: JSON.stringify({ ...JSON.parse(fcm.FCM_SERVICE_ACCOUNT), private_key: SHORT_RSA }) },
        FCM,
        "fcm_unset",
      ],
    ] as const) {
      const { pusher, asked, alerts } = world(env as PushEnv);
      expect(await pusher.push(target, WAKE), label).toBe("off");
      expect([asked, alerts], label).toEqual([[], [{ alert }]]);
    }
  });
});
