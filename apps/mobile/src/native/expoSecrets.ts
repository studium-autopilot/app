/** `SecretStore` on expo-secure-store (iOS Keychain), readable after the first unlock, never synced or restored elsewhere. */
import * as SecureStore from "expo-secure-store";
import type { SecretStore } from "./credentials";

const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export function createKeychainStore(): SecretStore {
  return {
    get: (key) => SecureStore.getItemAsync(key, OPTIONS),
    set: (key, value) => SecureStore.setItemAsync(key, value, OPTIONS),
    delete: (key) => SecureStore.deleteItemAsync(key, OPTIONS),
  };
}
