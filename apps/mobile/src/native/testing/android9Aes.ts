import { vi } from "vitest";
import { registeredWebModule } from "./expoShim";

interface AesWebModule {
  decryptAsync(...args: unknown[]): Promise<Uint8Array>;
}

/**
 * expo-crypto's decryption as it is before 58.0.9 on Android 9 and older (expo/expo#54151): Conscrypt counts the tag in its output
 * estimate, so the module returns the plaintext and the 16 bytes it reserved for the tag, never written, after it.
 */
export function onAndroid9(): void {
  const aes = registeredWebModule<AesWebModule>("ExpoCryptoAES");
  const decrypt = aes.decryptAsync.bind(aes);
  vi.spyOn(aes, "decryptAsync").mockImplementation(async (...args) => {
    const plaintext = await decrypt(...args);
    const reserved = new Uint8Array(plaintext.length + 16);
    reserved.set(plaintext);
    return reserved;
  });
}
