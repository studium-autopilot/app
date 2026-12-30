/**
 * Lernplan changes an AI assistant sent, new decks and card changes among them (docs/connector.md), on this device: each one listed from a connection the
 * student confirmed is fetched, opened with K and applied on its own (`services/assistantChanges.ts`), oldest first, then deleted
 * on the server. Exactly once, as decks are taken: the change's id is done in memory from the moment its transaction queues
 * (`doneFromNow`) and stored by that transaction, a listing drops a done id only as `common.ts#heard` allows, and a `DELETE` that
 * failed is tried again while a listing names the change (`settlePlan`). One pass at a time (`Runtime.planApplying`); it reads the
 * listing again after each change, so one heard meanwhile is applied in the same pass. Changes apply in the order they were sent:
 * a pass stops at a change it can't fetch (offline, a server error), and no newer one applies before it; one the server no longer
 * has or that doesn't open is settled and the pass goes on. Only a connection the student confirms late brings changes older than
 * one applied (`ConnectorValues.appliedSent`), which apply conservatively (`planOutcome.ts`). Nothing about a change goes to a
 * notification or the lock screen.
 */
import { openPlanChange, type PlanChange, type PlanEntry } from "@studium-autopilot/connector/client";
import type { ConnectorValues } from "../../data/deviceRepo";
import { applyPlanChange, type ReceivedChange } from "../assistantChanges";
import type { Runtime } from "../runtime";
import {
  clientOf,
  deleteInboxEntry,
  doneFromNow,
  forgetLink,
  keychainOf,
  sawCards,
  sawChapterLists,
  sawDeckDeletes,
  sawPlan,
  setConnector,
} from "./common";
import { refreshConnections } from "./link";

/** How long after the server's last word Heute or the Lernplan asks it for changes when they get focus. */
export const PLAN_CHECK_AFTER_MS = 60_000;

/** The changes to apply: listed, not done, sent by a connection the student confirmed that hasn't ended; oldest first. */
export const waitingChanges = (values: Pick<ConnectorValues, "plan" | "planDone" | "connections">): PlanEntry[] =>
  values.plan
    .filter((entry) => !values.planDone.includes(entry.id))
    .filter((entry) =>
      values.connections.some(
        (connection) => connection.id === entry.connection && !connection.new && connection.ended === null,
      ),
    )
    .sort((a, b) => a.sent - b.sent);

/**
 * After every listing heard (an upload, a heartbeat, the check-in, a look at the connections): applies what waits. Resolves true
 * when a change altered the student's plan, so the snapshot may go up at once (`contactPlan.ts`). Never rejects.
 */
export function applyPlanChanges(rt: Runtime): Promise<boolean> {
  if (rt.connector.planApplying) return rt.connector.planApplying;
  const run = applyWaiting(rt)
    .catch((error: unknown) => {
      rt.deps.onError?.(error, "connector");
      return false;
    })
    .finally(() => {
      rt.connector.planApplying = null;
    });
  rt.connector.planApplying = run;
  return run;
}

/** Heute or the Lernplan got focus: the server is asked when its last word is a minute old, then what waits is applied. */
export async function checkPlanChanges(rt: Runtime): Promise<boolean> {
  if (!rt.connector.linked || !sawPlan(rt)) return false;
  const last = rt.device.connector.contactAt;
  if (last === null || rt.deps.clock.now() - last >= PLAN_CHECK_AFTER_MS) await refreshConnections(rt);
  return applyPlanChanges(rt);
}

/** A deletion, cards or a chapter list only from the consent that names them: below it, the server's gate notwithstanding, the change reads as unopened. */
const consented = (rt: Runtime, change: PlanChange): boolean =>
  (change.deleteDecks === undefined || sawDeckDeletes(rt)) &&
  ((change.newDeck === undefined && change.cards === undefined) || sawCards(rt)) &&
  (change.chapterList === undefined || sawChapterLists(rt));

async function applyWaiting(rt: Runtime): Promise<boolean> {
  if (!rt.connector.linked || !sawPlan(rt)) return false;
  await settlePlan(rt);
  const tried = new Set<string>();
  let changed = false;
  for (;;) {
    const next = waitingChanges(rt.device.connector).find((entry) => !tried.has(entry.id));
    if (!next || !rt.connector.linked) return changed;
    tried.add(next.id);
    const step = await applyOne(rt, next);
    if (step === "waits") return changed;
    changed = step === "changed" || changed;
  }
}

/** What became of one change: applied and the plan changed, settled (applied as it was, gone, broken, ended), or waiting. */
type Step = "changed" | "settled" | "waits";

/**
 * Fetched, opened and applied. Without an answer (offline, a server error) nothing happens, the pass stops and the next one asks
 * again; a change the server no longer has leaves the listing; one that doesn't open with this device's K, or whose payload the
 * reader refuses, or whose answer the client can't read, is done without a change and shown as such: asking again would bring
 * the same bytes.
 */
async function applyOne(rt: Runtime, entry: PlanEntry): Promise<Step> {
  const client = clientOf(rt);
  const open = rt.deps.connector?.open;
  const link = await keychainOf(rt).link();
  if (!client || !open || !link) return "waits";
  const answer = await client.planChange(link, entry.id);
  if (answer.kind === "gone") {
    await forgetLink(rt);
    return "waits";
  }
  const unreadable = answer.kind === "refused" && answer.error === "unreadable";
  if (answer.kind !== "ok" && !unreadable) return "waits";
  if (answer.kind === "ok" && answer.value === null) {
    await setConnector(rt, { plan: rt.device.connector.plan.filter((listed) => listed.id !== entry.id) });
    return "settled";
  }
  const blob = answer.kind === "ok" ? answer.value : null;
  let change: PlanChange | null = null;
  try {
    const opened =
      blob?.id === entry.id ? await openPlanChange(open, link.key, link.linkId, entry.id, blob.sealed) : null;
    if (opened?.kind === "ok" && consented(rt, opened.change)) change = opened.change;
  } catch (error) {
    rt.deps.onError?.(error, "connector");
  }
  // Ended, applied or gone meanwhile: not applied.
  if (!waitingChanges(rt.device.connector).some((waiting) => waiting.id === entry.id)) return "settled";
  const from = rt.device.connector.connections.find((connection) => connection.id === entry.connection);
  const values = rt.device.connector;
  const sent = blob?.sent ?? entry.sent;
  const late = values.appliedSent !== null && sent < values.appliedSent;
  const received: ReceivedChange = {
    id: entry.id,
    sent,
    from: from ? { client: from.client, kind: from.kind } : null,
    change,
    late,
  };
  // Done in memory from the moment the transaction queues, and written by it onto the value as stored then (as
  // `sentDecks.ts#take`): a listing heard meanwhile lands after the commit and keeps the id done, and nothing read before is
  // written back after.
  const appliedAt = rt.deps.clock.now();
  const done = (held: ConnectorValues): ConnectorValues => ({
    ...held,
    planDone: [...held.planDone.filter((id) => id !== entry.id), entry.id],
    appliedAt,
    appliedSent: change ? Math.max(held.appliedSent ?? sent, sent) : held.appliedSent,
  });
  rt.device = { ...rt.device, connector: done(values) };
  doneFromNow(rt, entry.id);
  let changed: boolean;
  try {
    changed = await applyPlanChange(rt, received, done);
  } catch (error) {
    // Rolled back: waits again, released after any write that queued meanwhile, with the marks it had before.
    const back = { appliedAt: values.appliedAt, appliedSent: values.appliedSent };
    await setConnector(rt, { planDone: rt.device.connector.planDone.filter((id) => id !== entry.id), ...back }).catch(
      () => undefined,
    );
    rt.deps.onError?.(error, "connector");
    return "waits";
  }
  // Applied is applied: a `DELETE` that fails here waits (`settlePlan`).
  await deleteInboxEntry(rt, entry.id, "plan", (client, link, id) => client.deletePlanChange(link, id)).catch(
    (error: unknown) => rt.deps.onError?.(error, "connector"),
  );
  return changed ? "changed" : "settled";
}

/** The `DELETE`s that waited: each change done that the last listing still names. */
export async function settlePlan(rt: Runtime): Promise<void> {
  const { plan, planDone } = rt.device.connector;
  for (const id of planDone)
    if (plan.some((entry) => entry.id === id))
      await deleteInboxEntry(rt, id, "plan", (client, link, entryId) => client.deletePlanChange(link, entryId));
}
