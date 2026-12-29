/**
 * The student's access to their Notion in the Keychain (this device only, after first unlock), and the secret of a sign-in under
 * way, which must outlast the app: iOS may end it while the student is in the browser. Never in a log, the snapshot or a device
 * value.
 */
import { isSecret, isToken, readAccess, type NotionAccess } from "@studium-autopilot/notion";
import type { SecretStore } from "../../native/credentials";

const ACCESS = "notion.access";
const PENDING = "notion.pending";

export interface PendingSignIn {
  verifier: string;
  startedAt: number;
}

export interface NotionKeychain {
  access(): Promise<Pick<NotionAccess, "accessToken" | "refreshToken"> | null>;
  saveAccess(access: NotionAccess): Promise<void>;
  pending(): Promise<PendingSignIn | null>;
  savePending(pending: PendingSignIn): Promise<void>;
  forgetPending(): Promise<void>;
  forgetAccess(): Promise<void>;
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
      const value = parsed(await store.get(PENDING)) as Partial<PendingSignIn> | null;
      return isSecret(value?.verifier) && typeof value.startedAt === "number"
        ? { verifier: value.verifier, startedAt: value.startedAt }
        : null;
    },
    savePending: (pending) => store.set(PENDING, JSON.stringify(pending)),
    forgetPending: () => store.delete(PENDING),
    forgetAccess: () => store.delete(ACCESS),
    async forget() {
      await store.delete(ACCESS);
      await store.delete(PENDING);
    },
  };
}
