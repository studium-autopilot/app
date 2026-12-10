/**
 * One scenario of the Lernplan-change model (`planModel.ts`) run against the store and the stand-in connector, slot by slot: the
 * student's acts through the store's actions, changes listed by the inbox (`planStore.ts#inbox`), refreshes and the late
 * confirmation as the scenario says. Then the same in the reference, and the two compared: what the plan shows, what is stored,
 * and whether a record says „selbst geändert“ with no act of the student's after the change was sent.
 */
import { expect } from "vitest";
import type { PlanChange } from "@studium-autopilot/connector/client";
import { openNodeDb } from "../../data/testing/nodeDb";
import { storedPlanSettings, storedTicks } from "../../data/userRepo";
import type { AssistantChange } from "../assistantChanges";
import { closeStores, linked, NOON } from "./connectorStore";
import { change, K, KEYS, listings, SEM, short, show, shown, SLOT, SLOTS, T, write, type ChangeEv, type Ref, type Scenario, type Write } from "./planModel";
import { inbox, intercept, share } from "./planStore";

export interface Outcome {
  /** What differs from the reference, if anything. */
  mismatch: string | null;
  /** A record that blames the student for what they didn't do. */
  blame: string | null;
  /** The reference step by step, for the report. */
  steps: string[];
}

interface Step {
  t: number;
  label: string;
  op: (ref: Ref) => void;
}

const asChange = (ev: ChangeEv): Omit<PlanChange, "v"> => {
  const yes = ev.asks.filter(([, done]) => done).map(([id]) => id);
  const no = ev.asks.filter(([, done]) => !done).map(([id]) => id);
  return {
    ...(ev.asks.length ? { module: "B110", semester: SEM } : {}),
    ...(yes.length ? { understood: yes } : {}),
    ...(no.length ? { notUnderstood: no } : {}),
    ...(ev.share !== undefined ? { share: ev.share } : {}),
  } as Omit<PlanChange, "v">;
};

export async function run(s: Scenario): Promise<Outcome> {
  const opened = await linked(s.late ? "plan-new" : "plan");
  const changes = inbox(opened.server);
  intercept(opened.server, changes.wrap);
  const { store, env, advance } = opened;
  let now = NOON;
  const to = (t: number) => {
    advance(t - now);
    now = t;
  };
  const stored = async () => {
    const db = openNodeDb(env.dbPath);
    const ticks = (await storedTicks(db)).filter((t) => KEYS.includes(t.key));
    const settings = await storedPlanSettings(db);
    await db.close();
    return { ticks, settings };
  };
  const ticked = async () => new Set((await stored()).ticks.filter((t) => t.done).map((t) => t.key));
  /** What the student's act at `slot` stored: every row of theirs that counts from then. */
  const studentWrites = async (slot: number): Promise<Write[]> =>
    (await stored()).ticks.filter((t) => t.origin === "student" && t.effectiveAt >= T(slot) && t.effectiveAt < T(slot + 1)).map((t) => ({ key: t.key, done: t.done }));
  const ref: Ref = { ticked: await ticked(), at: new Map(), share: share(store), shareAt: 0 };
  const steps: Step[] = [];
  const tickActs: number[] = [];
  const studentKeys: { t: number; keys: string[] }[] = [];
  const shareActs: number[] = [];
  const records = new Map<string, AssistantChange>();
  const byId = new Map(s.events.flatMap((ev) => (ev.kind === "change" ? [[ev.id, ev] as const] : [])));
  const listAt = listings(s.events);
  let confirmed = !s.late;
  let beforeConfirm = -Infinity;
  let seen = 0;
  /**
   * After a refresh or the confirmation: the changes applied since. Late, by the scenario and not by the order the app applied
   * them in: a change of the connection confirmed late, sent before one applied while it waited. All others go in at `sent`.
   */
  const heard = (slot: number) => {
    for (const record of store.getSnapshot().assistantChanges) records.set(record.id, record);
    for (const id of changes.deleted.slice(seen)) {
      const ev = byId.get(id)!;
      const sent = T(ev.slot);
      const late = ev.conn === "B" && sent < beforeConfirm;
      if (!confirmed) beforeConfirm = Math.max(beforeConfirm, sent);
      const before = new Set(studentKeys.filter((w) => w.t > sent && w.t <= T(slot)).flatMap((w) => w.keys));
      steps.push({ t: late ? T(slot) + SLOT / 2 : sent, label: `change ${id.slice(0, 5)}${late ? " (late)" : ""}`, op: (r) => change(r, ev, sent, late, before) });
    }
    seen = changes.deleted.length;
  };
  const delivered = new Set<string>();
  const deliver = (slot: number) => {
    for (const [id, at] of listAt) {
      if (delivered.has(id) || at > slot) continue;
      const ev = byId.get(id)!;
      changes.send(id, T(ev.slot), asChange(ev), ev.conn === "B" ? "grant-chatgpt.com" : "grant-claude.ai");
      if (ev.fail) changes.failOnce(id);
      delivered.add(id);
    }
  };
  for (let slot = 1; slot <= SLOTS; slot++) {
    to(T(slot));
    for (const ev of s.events.filter((e) => e.slot === slot)) {
      if (ev.kind === "understood" || ev.kind === "heute") {
        const before = await ticked();
        const key = K(ev.id);
        const done = ev.kind === "heute" ? !before.has(key) : !shown(before)[KEYS.indexOf(key)];
        if (ev.kind === "heute") await store.actions.setTick("B110", key, done);
        else await store.actions.setUnderstood("B110", key, done);
        const writes = await studentWrites(slot);
        if (writes.length) tickActs.push(T(slot));
        studentKeys.push({ t: T(slot), keys: writes.map((w) => w.key) });
        steps.push({ t: T(slot), label: `student ${ev.kind} ${ev.id}=${done}`, op: (r) => write(r, writes, T(slot)) });
      } else if (ev.kind === "share") {
        await store.actions.setPlanSettings({ sharePercent: ev.value });
        shareActs.push(T(slot));
        steps.push({ t: T(slot), label: `student share ${ev.value}`, op: (r) => void Object.assign(r, { share: ev.value, shareAt: T(slot) }) });
      } else if (ev.kind === "other") {
        await store.actions.setPlanSettings({ preLearn: !store.getSnapshot().plan.settings.preLearn });
        steps.push({ t: T(slot), label: "student preLearn", op: () => undefined });
      } else if (ev.kind === "undo") {
        for (const record of store.getSnapshot().assistantChanges) records.set(record.id, record);
        const outcome = await store.actions.undoAssistantChanges();
        const writes = await studentWrites(slot);
        const after = await stored();
        const shareWrite = after.settings.written?.origin === "student" && after.settings.written.at >= T(slot);
        const value = share(store);
        if (writes.length) tickActs.push(T(slot));
        studentKeys.push({ t: T(slot), keys: writes.map((w) => w.key) });
        if (shareWrite) shareActs.push(T(slot));
        const label = `undo ${JSON.stringify(outcome)} ${JSON.stringify(writes.map((w) => [short(w.key), w.done]))}${shareWrite ? ` share=${value}` : ""}`;
        steps.push({ t: T(slot), label, op: (r) => (write(r, writes, T(slot)), shareWrite && Object.assign(r, { share: value, shareAt: T(slot) })) });
      }
    }
    if (slot === s.confirmAt && !confirmed) {
      await store.actions.confirmConnection("grant-chatgpt.com");
      confirmed = true;
      heard(slot);
    }
    deliver(slot);
    if (s.refresh.includes(slot)) {
      await store.actions.refreshConnections();
      heard(slot);
    }
  }
  to(T(SLOTS + 1));
  deliver(Infinity);
  if (!confirmed) await store.actions.confirmConnection("grant-chatgpt.com");
  confirmed = true;
  heard(SLOTS + 1);
  for (let i = 0; i < 3; i++) {
    await store.actions.refreshConnections();
    heard(SLOTS + 1);
  }
  const lines: string[] = [];
  for (const step of steps.sort((a, b) => a.t - b.t)) {
    step.op(ref);
    lines.push(`t${((step.t - NOON) / SLOT).toFixed(1)} ${step.label} -> {${[...ref.ticked].map(short).sort().join(",")}} share=${ref.share}`);
  }
  const final = await ticked();
  const finalShare = share(store);
  const set = (keys: ReadonlySet<string>) => [...keys].map(short).sort().join(",");
  let mismatch: string | null = null;
  if (JSON.stringify(shown(final)) !== JSON.stringify(shown(ref.ticked)) || finalShare !== ref.share)
    mismatch = `VISIBLE actual {${set(final)}} share=${finalShare} / expected {${set(ref.ticked)}} share=${ref.share}`;
  else if (set(final) !== set(ref.ticked)) mismatch = `STORED actual {${set(final)}} / expected {${set(ref.ticked)}}`;
  let blame: string | null = null;
  for (const record of records.values()) {
    if (record.broken) blame = `${record.id.slice(0, 5)} broken (the harness sealed it wrong)`;
    if (record.kept > 0 && !tickActs.some((t) => t > record.sent)) blame = `${record.id.slice(0, 5)} kept=${record.kept}, no tick of the student's after it was sent`;
    if (record.shareKept && !shareActs.some((t) => t > record.sent)) blame = `${record.id.slice(0, 5)} shareKept, no share set by the student after it was sent`;
  }
  await closeStores();
  return { mismatch, blame, steps: lines };
}

/** Runs the scenarios and fails with every mismatch or blame, each with its scenario and the reference step by step. */
export async function check(scenarios: readonly [string, Scenario][]): Promise<void> {
  const fails: string[] = [];
  for (const [name, scenario] of scenarios) {
    const out = await run(scenario);
    if (out.mismatch || out.blame) fails.push([`${name}: ${out.mismatch ?? ""} ${out.blame ?? ""}`, show(scenario), ...out.steps.map((l) => `    ${l}`)].join("\n"));
  }
  expect(fails.join("\n\n")).toBe("");
}

/** `n` seeds from `from`; `PLAN_MODEL_SEEDS` sets how many. */
export const seeds = (from: number, n: number) => Array.from({ length: Number(process.env.PLAN_MODEL_SEEDS ?? n) }, (_, i) => from + i);
