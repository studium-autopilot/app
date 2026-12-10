/**
 * Test support, imported only by tests: a database as the transaction synced writes take (`SyncedTx`), for a test that sets rows
 * or events up by hand, as another app version or a device not in the test would have written them.
 */
import type { Db } from "../db";
import type { SyncedTx } from "../syncedTx";

export const syncedTx = (db: Db): SyncedTx => db as SyncedTx;
