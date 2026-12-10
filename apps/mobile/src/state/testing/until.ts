/**
 * Test support, imported only by tests: `vi.waitFor` with a guard against a stuck wait in place of Vitest's 1 s, which is a speed
 * limit in disguise. On 1.12.2026 the store's deletion after `foreground()` took longer than 1 s on a busy PC and the test failed;
 * it passes alone. A wait that never holds still fails, after a minute.
 */
import { vi } from "vitest";

export const UNTIL_MS = 60_000;

/** Resolves once `check` passes (returns or resolves without throwing), retrying every 50 ms for up to `UNTIL_MS`. */
export const until = <T>(check: () => T | Promise<T>): Promise<T> => vi.waitFor(check, { timeout: UNTIL_MS });
