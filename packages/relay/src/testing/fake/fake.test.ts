/**
 * The HTTP-level fake: the contract every relay passes, and that it runs the Worker's own schema, every migration of it.
 */
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { relayContract } from "./contract";
import { FAKE_INVITE, FAKE_ORIGIN, fakeRelay } from "./fakeRelay";
import { RELAY_MIGRATIONS } from "./sqlDb";

relayContract("the fake", async () => {
  const fake = await fakeRelay();
  return {
    fetch: (input, init) => fake.fetch(input, init),
    origin: FAKE_ORIGIN,
    invite: FAKE_INVITE,
    settled: () => fake.settled(),
  };
});

describe("the fake's database", () => {
  it("applies every migration of the Worker's relay database", () => {
    const folder = fileURLToPath(new URL("../../../../../apps/connector/migrations/relay/", import.meta.url).href);
    expect(RELAY_MIGRATIONS).toHaveLength(readdirSync(folder).filter((name) => name.endsWith(".sql")).length);
  });
});
