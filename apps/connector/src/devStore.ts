/**
 * Dev mode's demo token: `Authorization: Bearer dev` on `/mcp` is the demo student, whose snapshot is built from the demo world
 * once per Berlin day and isolate, sealed with a key that lives only in this isolate, and opened on every request as a student's
 * is (AES-GCM, gunzip, contract check). Only `dev.ts` imports this; real tokens go through OAuth as in production.
 */
import { openSnapshot, sealSnapshot, type Authenticator, type Platform } from "@studium-autopilot/connector";
import { demoAgentSnapshot, type DemoCentralFiles } from "@studium-autopilot/connector/demo";
import { berlinToday, type Clock } from "@studium-autopilot/core";

export const DEV_TOKEN = "dev";
const LINK = "demo";

export function devAuthenticator(platform: Platform, clock: Clock, central: DemoCentralFiles): Authenticator {
  // Made on the first request: Workers allow no random values at module scope.
  let key: Uint8Array | null = null;
  let sealed: { day: string; blob: Promise<{ blob: Uint8Array; at: number }> } | null = null;
  const current = (key: Uint8Array) => {
    const day = berlinToday(clock);
    if (sealed?.day !== day) {
      const at = clock.now();
      sealed = {
        day,
        blob: demoAgentSnapshot(clock, central).then(async (snapshot) => ({
          blob: await sealSnapshot(platform, key, LINK, snapshot),
          at,
        })),
      };
    }
    return sealed.blob;
  };
  return {
    async authenticate(token) {
      if (token !== DEV_TOKEN) return null;
      const linkKey = (key ??= platform.crypto.randomBytes(32));
      return {
        grantId: "dev",
        async snapshot() {
          const { blob, at } = await current(linkKey);
          const read = await openSnapshot(platform, linkKey, LINK, blob);
          return read.kind === "ok"
            ? { kind: "ok", record: { snapshot: read.snapshot, uploadedAt: at, checkedAt: at } }
            : { kind: "unreadable" };
        },
      };
    },
  };
}
