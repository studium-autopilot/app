/**
 * Secrets on this device: the university user name and password, and the two calendar feed links (they carry access tokens).
 * On iOS they live in the Keychain via expo-secure-store with "after first unlock, this device only": a background refresh can
 * read them while the phone is locked, and they never travel to another device or into a backup.
 */
import type { FeedId } from "@studium-autopilot/uni";

export interface SecretStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

const USER_NAME = "uni.username";
const PASSWORD = "uni.password";
const MAIL_FROM = "mail.from";
const feedKey = (feed: FeedId) => `feed.${feed}`;

export interface Credentials {
  userName(): Promise<string | null>;
  /** Called only right before a login POST (see `Credentials.readPassword` in packages/uni). */
  password(): Promise<string | null>;
  save(userName: string, password: string): Promise<void>;
  feedUrl(feed: FeedId): Promise<string | null>;
  setFeedUrl(feed: FeedId, url: string | null): Promise<void>;
  /** The address the Postfach sends from, as the student chose it on this device. */
  mailFrom(): Promise<string | null>;
  setMailFrom(address: string): Promise<void>;
  /** Signing out: user name, password, feed links and the sending address. */
  clear(): Promise<void>;
}

export function createCredentials(store: SecretStore): Credentials {
  return {
    userName: () => store.get(USER_NAME),
    password: () => store.get(PASSWORD),
    async save(userName, password) {
      await store.set(USER_NAME, userName);
      await store.set(PASSWORD, password);
    },
    feedUrl: (feed) => store.get(feedKey(feed)),
    async setFeedUrl(feed, url) {
      if (url === null) await store.delete(feedKey(feed));
      else await store.set(feedKey(feed), url);
    },
    mailFrom: () => store.get(MAIL_FROM),
    setMailFrom: (address) => store.set(MAIL_FROM, address),
    async clear() {
      for (const key of [USER_NAME, PASSWORD, feedKey("ilias-calendar"), feedKey("alma-timetable"), MAIL_FROM])
        await store.delete(key);
    },
  };
}

/** For tests and the demo: nothing leaves memory. */
export function memorySecretStore(): SecretStore {
  const values = new Map<string, string>();
  return {
    get: async (key) => values.get(key) ?? null,
    set: async (key, value) => void values.set(key, value),
    delete: async (key) => void values.delete(key),
  };
}
