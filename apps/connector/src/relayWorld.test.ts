/**
 * The sync relay on Miniflare's D1 and R2, workerd's own: every behaviour suite the fake runs (`packages/relay/src/testing/
 * suites`), so claim → R2 → confirm, its failure paths, the caps, the open gate's pool and limits, the janitor, deletion, the sweep, the brake and the counters
 * hold on the database and bucket production uses, not only on sql.js and memory; the suites that need D1's count of rows read
 * and written run here only.
 */
import { brakeSuite, capSuite, claimSuite, janitorSuite, openSuite, sweepSuite, usageSuite, type StartWorld } from "@studium-autopilot/relay/testing";
import { miniflareWorld, type MiniflareWorld } from "./testingRelay";

const start: StartWorld = (options) => miniflareWorld(options);

claimSuite("Miniflare's D1 and R2", start);
capSuite("Miniflare's D1 and R2", start);
janitorSuite("Miniflare's D1 and R2", start);
openSuite("Miniflare's D1 and R2", start);
sweepSuite("Miniflare's D1 and R2", start);
brakeSuite("Miniflare's D1 and R2", start, { countsRows: true });
usageSuite("Miniflare's D1 and R2", start, { countsRows: true, usage: (world) => (world as MiniflareWorld).usage });
