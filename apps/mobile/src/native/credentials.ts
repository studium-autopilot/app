/**
 * Secrets on this device: the university user name and password, and the two calendar feed links (they carry access tokens).
 * On iOS they live in the Keychain via expo-secure-store with "after first unlock, this device only": a background refresh can
 * read them while the phone is locked, and they never travel to another device or into a backup.
 */
import { memorySecretStore, type SecretStore } from "@studium-autopilot/bridge";
import type { FeedId } from "@studium-autopilot/uni";
export { memorySecretStore, type SecretStore };

const USER_NAME = "uni.username";
const PASSWORD = "uni.password";
const MAIL_FROM = "mail.from";
const MAIL_SIGNATURE = "mail.signature";
const feedKey = (feed: FeedId) => `feed.${feed}`;

export interface Credentials {
  userName(): Promise<string | null>;
  /**
   * The stored password, only for the user name it was stored with: null for any other, also while another account is being
   * stored. Called only right before a login POST (see `Credentials.readPassword` in packages/uni).
   */
  password(userName: string): Promise<string | null>;
  save(userName: string, password: string): Promise<void>;
  feedUrl(feed: FeedId): Promise<string | null>;
  setFeedUrl(feed: FeedId, url: string | null): Promise<void>;
  /** The address the Postfach sends from, as the student chose it on this device. */
  mailFrom(): Promise<string | null>;
  setMailFrom(address: string): Promise<void>;
  /** The lines under the student's mails: a name, often a matriculation number or a phone number, so it lies here too. */
  mailSignature(): Promise<string | null>;
  setMailSignature(text: string): Promise<void>;
  /** Signing out: user name, password, feed links, the sending address and the signature. */
  clear(): Promise<void>;
}

export function createCredentials(store: SecretStore): Credentials {
  return {
    userName: () => store.get(USER_NAME),
    async password(userName) {
      // The name before and after: while another account is stored, the password read in between may be either one's.
      const isStored = async () => (await store.get(USER_NAME))?.trim() === userName.trim();
      if (!(await isStored())) return null;
      const password = await store.get(PASSWORD);
      return (await isStored()) ? password : null;
    },
    async save(userName, password) {
      // Another account's password goes first: an app that ends between the two writes must not find it under the new name.
      if ((await store.get(USER_NAME))?.trim() !== userName.trim()) await store.delete(PASSWORD);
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
    mailSignature: () => store.get(MAIL_SIGNATURE),
    setMailSignature: (text) => (text ? store.set(MAIL_SIGNATURE, text) : store.delete(MAIL_SIGNATURE)),
    async clear() {
      const feeds = [feedKey("ilias-calendar"), feedKey("alma-timetable")];
      for (const key of [USER_NAME, PASSWORD, ...feeds, MAIL_FROM, MAIL_SIGNATURE]) await store.delete(key);
    },
  };
}
