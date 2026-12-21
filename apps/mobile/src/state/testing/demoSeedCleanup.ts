/**
 * Vitest globalSetup teardown for the lazily created per-run demo seed folder (`connectorStore.ts`).
 * Setup is a no-op so running unrelated unit tests incurs zero overhead.
 */
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default function setup() {
  const dir = join(tmpdir(), `sa-demo-seed-${process.pid}`);
  process.env.SA_DEMO_SEED_DIR = dir;
  return () => {
    for (const target of [dir, `${dir}.lock`]) {
      try {
        rmSync(target, { recursive: true, force: true, maxRetries: 3 });
      } catch {
        // Best-effort cleanup of temp seed folder.
      }
    }
  };
}
