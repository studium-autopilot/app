/**
 * Test support: the client's steps against the relay's HTTP-level fake (the server itself on sql.js), as any device kind calls
 * them, with the fake's stand-in for App Attest (`testing/fake/attest.ts`). Every request a device sent is kept, to search for
 * what must never leave it.
 */
import { fakeRelay, type FakeRelay } from "../../testing/fake";
import { webRelayPlatform } from "../../testing/platforms";
import type { SpaceGate } from "../../server";
import type { CreationGate } from "../create";
import type { ClientAnswer, ClientDeps, ClientRequest } from "../http";

export { fakeAttest } from "../../testing/fake";
export const platform = webRelayPlatform;

/** The fake's invite as a creation gate (tests and the e2e only, never a build). */
export const inviteCreation = (invite: string): CreationGate => ({
  kind: "invite",
  prove: async () => ({ kind: "proof", proof: { kind: "invite", invite } }),
});

export interface ClientWorld {
  fake: FakeRelay;
  /** Every request any device sent, in order, as the server got it. */
  sent: ClientRequest[];
  /** A device's deps; offline while `online()` is false. */
  device(online?: () => boolean): ClientDeps;
  /** The brake at `step` until the end of the day; isolates read it within a minute. */
  brake(step: 0 | 1 | 2 | 3): Promise<void>;
}

/** `gates`: the server's creation gates in place of the fake's own (the invite, `open` and the App Attest stand-in). */
export async function clientWorld(gates?: SpaceGate[]): Promise<ClientWorld> {
  const fake = await fakeRelay(gates ? { gates } : { attest: true });
  const sent: ClientRequest[] = [];
  return {
    fake,
    sent,
    device: (online = () => true) => ({
      platform,
      async http(request): Promise<ClientAnswer | null> {
        sent.push(request);
        if (!online()) return null;
        const response = await fake.fetch(`${fake.origin}/v1/sync/${request.path}`, {
          method: request.method,
          headers: request.headers,
          ...(request.body !== undefined ? { body: request.body as NonNullable<RequestInit["body"]> } : {}),
        });
        const body = new Uint8Array(await response.arrayBuffer());
        return { status: response.status, header: (name) => response.headers.get(name), body };
      },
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
}
