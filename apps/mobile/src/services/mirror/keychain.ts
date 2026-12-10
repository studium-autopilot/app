/**
 * The mirror's password on this device: one Keychain item `mirror.password` (`native/expoSecrets.ts`: after first unlock, this
 * device only, so the background task reads it while the phone is locked, and it never reaches another device or a backup). It
 * is read right before each request and goes only into that request's `Authorization` header (`native/mirrorHttp.ts`); never into
 * a log, the snapshot or the device values.
 */
import type { SecretStore } from "../../native/credentials";
import { basicAuthorization } from "../../native/mirrorHttp";

const PASSWORD = "mirror.password";

export interface MirrorKeychain {
  savePassword(password: string): Promise<void>;
  /** The header for `user`, null without a password. */
  authorization(user: string): Promise<string | null>;
  forget(): Promise<void>;
}

export function mirrorKeychain(store: SecretStore): MirrorKeychain {
  return {
    savePassword: (password) => store.set(PASSWORD, password),
    async authorization(user) {
      const password = await store.get(PASSWORD);
      return password === null ? null : basicAuthorization(user, password);
    },
    forget: () => store.delete(PASSWORD),
  };
}
