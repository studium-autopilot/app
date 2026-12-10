/**
 * The relay's contract (`packages/relay/src/testing/fake/contract.ts`) against the production Worker's own code path: `worker.ts`
 * with the switch on, the mount (`relayMount.ts`) and the R2 adapter, on Miniflare's D1 and R2. The fake passes the same contract,
 * so a device's tests on the fake hold here.
 */
import { relayContract } from "@studium-autopilot/relay/testing";
import { relayStorage, RELAY_ORIGIN } from "./testingRelay";
import { base64url, INVITE, PEPPER } from "./testing";
import production from "./worker";

relayContract("the Worker on Miniflare", async () => {
  const { mf, db, r2 } = await relayStorage();
  const env = { RELAY: db, SYNC: r2, PEPPER: base64url(PEPPER), INVITE, SYNC_RELAY: "on" } as unknown as Parameters<typeof production.fetch>[1];
  const pending: Promise<unknown>[] = [];
  return {
    origin: RELAY_ORIGIN,
    invite: INVITE,
    fetch: (input, init) => production.fetch(new Request(input, init), env, { waitUntil: (promise) => void pending.push(promise) }),
    async settled() {
      while (pending.length > 0) await Promise.allSettled(pending.splice(0));
    },
    dispose: () => mf.dispose(),
  };
});
