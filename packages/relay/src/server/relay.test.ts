/**
 * The relay's server on the fake (sql.js and memory, the same SQL as the Worker's D1): every behaviour suite; those that need D1's
 * count of rows read and written run on Miniflare only. The Worker's tests
 * run the same suites on Miniflare's D1 and R2 (`apps/connector/src/relayWorld.test.ts`).
 */
import { fakeRelay } from "../testing/fake/fakeRelay";
import {
  brakeSuite,
  capSuite,
  claimSuite,
  janitorSuite,
  openSuite,
  sweepSuite,
  usageSuite,
  type StartWorld,
} from "../testing/suites";

const start: StartWorld = (options) => fakeRelay(options);

claimSuite("the fake", start);
capSuite("the fake", start);
janitorSuite("the fake", start);
sweepSuite("the fake", start);
brakeSuite("the fake", start, { countsRows: false });
usageSuite("the fake", start, { countsRows: false });
// With the App Attest stand-in, whose join lifts an open space's limits.
openSuite("the fake", (options) => fakeRelay({ ...options, attest: true }));
