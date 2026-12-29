/**
 * Test support, imported only by tests: the student's devices in one relay space on the relay's HTTP-level fake
 * (`@studium-autopilot/relay/testing`, the server itself on sql.js, held to the Worker by the contract test). Each device gets the
 * real backend over the real `relayHttp`, its own Keychain item (a new space through the fake's invite gate for the first, a join
 * for the others; one space key S for all), and can be taken offline. Or the store's relay deps (`deps`), whose setup steps start
 * and join spaces themselves through the `CreationProof` passed (an iPhone's by default: App Attest through the fake's stand-in,
 * then `open`). Every request any device sent is recorded as the server got it, to search for what must never leave a device
 * (`leaks.ts`).
 */
import { webPlatform, type WebGlobals } from "@studium-autopilot/connector";
import { newSpaceKey, type CreationProof, type RelayPlatform, type SpaceSecret } from "@studium-autopilot/relay";
import {
  fakeAttest,
  fakeRelay,
  inviteSpace,
  joinSpace,
  type FakeRelay,
  type Member,
} from "@studium-autopilot/relay/testing";
import { appAttestProof, type AppAttest } from "../relay/appAttest";
import type { SecretStore } from "../secretStore";
import { relayHttp, type RelayFetch } from "../relay/relayHttp";
import type { SyncBackend } from "../syncBackend";
import { relayKeychain } from "../relay/keychain";
import type { LiveDial } from "../relay/live";
import { relayBackend } from "../relay/relayBackend";
import { relayDeps } from "../relay/deps";
import type { RelayKeeper } from "../relay/keeper";

export const relayPlatformForTests: RelayPlatform = webPlatform(globalThis as unknown as WebGlobals);

/** App Attest as the fake's `app-attest` gate takes it (`@studium-autopilot/relay/testing`). */
export const FAKE_APP_ATTEST: AppAttest = { supported: () => true, attest: fakeAttest };

/**
 * An iPhone's `CreationProof` over `attest` (the fake's stand-in by default): App Attest, then `open`. The fake's `open` asks a few
 * hundred hashes, so no slice of the work needs a pause (and a test's fake timers would hold one).
 */
export const iphoneCreation = (attest: AppAttest = FAKE_APP_ATTEST): CreationProof =>
  appAttestProof(relayPlatformForTests, attest, async () => undefined);

export interface SentRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: Uint8Array;
  /** Who sent it, where the test said (`fetch`'s `device`). */
  device?: unknown;
}

export interface RelayWorld {
  fake: FakeRelay;
  /** S, the space's key. */
  key: Uint8Array;
  /** Every request a device sent, in order. */
  sent: SentRequest[];
  /** The fake's clock, which the devices read too. */
  clock: { now(): number; advance(ms: number): void };
  /** A new member of the space (the first one makes it), its item saved in `secrets` as the app's setup will. */
  connect(secrets: SecretStore): Promise<SpaceSecret>;
  /** `fetch` to the fake as a device sends it; offline while `online()` says so. */
  fetch(online?: () => boolean, device?: unknown): RelayFetch;
  /** The live channel to the fake as a device opens it; offline, or refused by the server, it closes as a platform's does. */
  dial(online?: () => boolean): LiveDial;
  backend(secrets: SecretStore, online?: () => boolean): SyncBackend;
  /** The store's relay deps over the fake: the backend and the setup steps, which start a space through `creation` (an iPhone's). */
  deps(
    secrets: SecretStore,
    online?: () => boolean,
    creation?: CreationProof,
    device?: unknown,
  ): { relay: SyncBackend; relaySetup: RelayKeeper };
  /** What the setup steps of `deps` reported through `onError`, in order. */
  errors: unknown[];
  /** What the relays of `deps` logged (their self-check's line), in order. */
  logs: string[];
  /** The brake at `step` (0 lifts it) until the end of the day, as the hourly check leaves it; isolates read it within a minute. */
  brake(step: 0 | 1 | 2 | 3): Promise<void>;
}

const headersOf = (headers: Readonly<Record<string, string>> | undefined) =>
  Object.fromEntries(Object.entries(headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]));

export async function relayWorld(): Promise<RelayWorld> {
  const fake = await fakeRelay({ attest: true });
  const key = newSpaceKey(relayPlatformForTests);
  const sent: SentRequest[] = [];
  const errors: unknown[] = [];
  const logs: string[] = [];
  let first: Member | null = null;
  const clock = { now: () => fake.now(), advance: (ms: number) => fake.advance(ms) };
  const world: RelayWorld = {
    fake,
    key,
    sent,
    clock,
    errors,
    logs,
    async connect(secrets) {
      const member = first
        ? await joinSpace(fake.fetch, fake.origin, first)
        : await inviteSpace(fake.fetch, fake.origin, fake.invite);
      first ??= member;
      const space = { space: member.space, slot: member.slot, token: member.token, key };
      await relayKeychain(secrets).saveSpace(space);
      return space;
    },
    fetch:
      (online = () => true, device) =>
      async (url, init) => {
        const body =
          init.body === undefined
            ? new Uint8Array(0)
            : typeof init.body === "string"
              ? new TextEncoder().encode(init.body)
              : init.body;
        sent.push({ method: init.method, url, headers: headersOf(init.headers), body, device });
        if (!online()) throw new TypeError("Network request failed");
        return fake.fetch(url, init as RequestInit);
      },
    dial:
      (online = () => true) =>
      (authorization, handlers) => {
        let end: Awaited<ReturnType<FakeRelay["connectLive"]>>["end"] = null;
        let gone = false;
        void (async () => {
          const answer = online() ? await fake.connectLive(authorization) : null;
          end = answer?.end ?? null;
          if (gone) return end?.close();
          if (!end) return handlers.closed(1006);
          handlers.opened();
          end.onclose = (code) => !gone && handlers.closed(code);
          end.onmessage = (text) => !gone && online() && handlers.message(text);
        })();
        return {
          send: (text) => online() && end?.send(text),
          close: () => {
            gone = true;
            end?.close();
          },
        };
      },
    backend: (secrets, online) =>
      relayBackend({
        dial: world.dial(online),
        http: relayHttp(fake.origin, world.fetch(online)),
        platform: relayPlatformForTests,
        secrets,
        clock,
      }),
    deps: (secrets, online, creation = iphoneCreation(), device) =>
      relayDeps({
        http: relayHttp(fake.origin, world.fetch(online, device)),
        dial: world.dial(online),
        platform: relayPlatformForTests,
        creation,
        secrets,
        clock,
        onError: (error) => void errors.push(error),
        log: (line) => void logs.push(line),
      }),
    async brake(step) {
      const until = (Math.floor(fake.now() / 86_400_000) + 1) * 86_400_000;
      await fake.rows(
        "UPDATE relay_brake SET step = ?1, until = ?2, reasons = 'test' WHERE id = 1",
        step,
        step === 0 ? 0 : until,
      );
      fake.advance(60_000);
    },
  };
  return world;
}
