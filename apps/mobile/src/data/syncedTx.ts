/**
 * The transaction a write of the student's synced data runs in (docs/sync.md › Merge). Only `services/rowWrite.ts` makes one: for
 * a local write (`syncedWrite`, `writeRows`, `writeEvent`), which stamps inside it and asks for a sync when it changed something,
 * and for a sync's merge (`mergeWrite`). Every write of synced data takes one (`putRow`, `deleteRow`, `putSyncedRows`, the
 * profile's fields, a learning event) and so does every stamp of the device's clock (`Stamper.next`, `provisional`, `took`), so a
 * plain transaction (`db.transaction`) can neither stamp nor write a synced row: typecheck says so. The lint rule
 * `studium/synced-tx` keeps every other file from making one (`as SyncedTx`).
 */
import type { Db } from "./db";

declare const synced: unique symbol;

export type SyncedTx = Db & { readonly [synced]: true };
