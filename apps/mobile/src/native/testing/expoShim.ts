/**
 * Test support, imported only by Vitest via `apps/mobile/vitest.config.mts`: minimal `expo` module shim so `expo-crypto`'s
 * JavaScript can load its web implementation in Node (where native modules do not exist) and tests can inspect registered
 * web modules without relative `node_modules/` imports.
 */
const webModules = new Map<string, object>();

export class NativeModule {}

export function registerWebModule<T extends object>(Module: new () => T, name?: string): T {
  const instance = new Module();
  if (name) webModules.set(name, instance);
  return instance;
}

export function registeredWebModule<T extends object>(name: string): T {
  const instance = webModules.get(name);
  if (!instance) throw new Error(`Web module "${name}" has not been registered`);
  return instance as T;
}

export class CodedError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class UnavailabilityError extends Error {}

export function requireNativeModule(): never {
  throw new Error("no native modules in Node");
}

export function requireOptionalNativeModule(): null {
  return null;
}
