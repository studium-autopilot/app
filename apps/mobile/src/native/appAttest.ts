/**
 * App Attest (`modules/app-attest`): Apple vouches that a new key belongs to a genuine install of this app, over a hash the server's
 * challenge and the upload secret make (`services/connector/link.ts`). A binary without the module (runtime 3 and older), the
 * Simulator and a Mac can't: `supported()` says so, and the app offers no link there.
 */
import { requireOptionalNativeModule } from "expo";

interface AppAttestModule {
  isSupported(): boolean;
  attest(clientDataHash: Uint8Array): Promise<{ keyId: string; object: string }>;
}

import type { AppAttest, Attested } from "@studium-autopilot/bridge/relay";
export type { AppAttest, Attested };

export function nativeAppAttest(): AppAttest {
  const native = requireOptionalNativeModule<AppAttestModule>("AppAttest");
  return {
    supported: () => {
      try {
        return native?.isSupported() ?? false;
      } catch {
        return false;
      }
    },
    async attest(clientDataHash) {
      if (!native) return { kind: "unsupported" };
      try {
        const { keyId, object } = await native.attest(clientDataHash);
        return { kind: "ok", keyId, object };
      } catch (error) {
        // Only the error's kind, never anything else it carries.
        const code = String((error as { code?: unknown } | null)?.code ?? "");
        return code.includes("UNSUPPORTED")
          ? { kind: "unsupported" }
          : code.includes("SERVER_UNAVAILABLE")
            ? { kind: "unavailable" }
            : { kind: "failed" };
      }
    },
  };
}
