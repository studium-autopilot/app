/**
 * The student's access to their Notion in the Keychain (this device only, after first unlock), and the secret of a sign-in under
 * way, which must outlast the app: iOS may end it while the student is in the browser. Never in a log, the snapshot or a device
 * value.
 */
import { isSecret, isToken, readAccess, type NotionAccess } from "@studium-autopilot/notion";
import type { SecretStore } from "../../native/credentials";

const ACCESS = "notion.access";
const PENDING = "notion.pending";

export interface NotionKeychain {
  access(): Promise<Pick<NotionAccess, "accessToken" | "refreshToken"> | null>;
  saveAccess(access: NotionAccess): Promise<void>;
  /** The verifier of the sign-in under way; another one, or none, once it was started anew or the link ended. */
  pending(): Promise<string | null>;
  savePending(verifier: string): Promise<void>;
  forgetPending(): Promise<void>;
  forget(): Promise<void>;
}

const parsed = (text: string | null): unknown => {
  try {
    return text === null ? null : JSON.parse(text);
  } catch {
    return null;
  }
};

export function notionKeychain(store: SecretStore): NotionKeychain {
  return {
    access: async () => readAccess(parsed(await store.get(ACCESS))),
    saveAccess: ({ accessToken, refreshToken }) =>
      isToken(accessToken) ? store.set(ACCESS, JSON.stringify({ accessToken, refreshToken })) : Promise.resolve(),
    async pending() {
      const verifier = await store.get(PENDING);
      return isSecret(verifier) ? verifier : null;
    },
    savePending: (verifier) => store.set(PENDING, verifier),
    forgetPending: () => store.delete(PENDING),
    async forget() {
      await store.delete(ACCESS);
      await store.delete(PENDING);
    },
  };
}
