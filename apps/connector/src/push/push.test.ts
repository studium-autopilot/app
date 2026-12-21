import { describe, expect, it } from "vitest";

import { APNS, ES256, FCM, REQUEST, START, WAKE, apnsEnv, claimsOf, fcmEnv, verifies, world } from "./testing";

describe("APNs", () => {
  it("an alert push to the device's environment: the prompt to tap with who asks, the request's id and the assistant's name only, under an ES256 token", async () => {
    const { env, publicKey } = await apnsEnv();
    const { pusher, asked, alerts, clock } = world(env);
    expect(await pusher.push(APNS, WAKE)).toBe("sent");
    expect(await pusher.push({ ...APNS, sandbox: true }, WAKE)).toBe("sent");
    const [first, second] = asked;
    expect([first?.url, second?.url]).toEqual([
      `https://api.push.apple.com/3/device/${APNS.token}`,
      `https://api.sandbox.push.apple.com/3/device/${APNS.token}`,
    ]);
    expect(first?.headers).toMatchObject({
      "apns-topic": "io.example.app",
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": `${clock.now / 1000 + 3_600}`,
    });
    expect(JSON.parse(first?.body ?? "")).toEqual({
      aps: {
        alert: { body: "claude.ai möchte eine Unterlage, tippen zum Senden" },
        "mutable-content": 1,
        "interruption-level": "active",
        category: "CONNECTOR_FILE_REQUEST",
      },
      request: REQUEST,
      assistant: "claude.ai",
    });
    expect(first?.redirect).toBe("manual");
    const jwt = (first?.headers.authorization ?? "").replace(/^bearer /, "");
    expect(claimsOf(jwt)).toEqual([
      { alg: "ES256", kid: "KEY1234567" },
      { iss: "TEAM123456", iat: clock.now / 1000 },
    ]);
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
    await pusher.push(APNS, {
      id: REQUEST,
      assistant: { kind: "local", host: "claude.ai" },
      expiresAt: START + 3_600_000,
    });
    await pusher.push(APNS, {
      id: REQUEST,
      assistant: { kind: "registered", host: "kapitel-3-folien.example" },
      expiresAt: START + 3_600_000,
    });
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

    const fcm = world((await fcmEnv()).env, (one) =>
      one.url.includes("oauth2") ? Response.json({ access_token: "access-1", expires_in: 3_600 }) : Response.json({}),
    );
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
