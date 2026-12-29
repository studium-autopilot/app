/**
 * Sending the snapshot (`contactPlan.ts` decides what and when): after every refresh, when the app goes to the background after
 * an edit, and right after linking. One at a time per app: a refresh and the background write that meet share the first. A throw
 * on the way (building or sealing the snapshot, the Keychain, the database) is the `app` problem, which the Daten row and the
 * topic show at once (`assistantText.ts`): nothing reaches the assistant then, and nothing else would say so.
 */
import {
  AGENT_LADDER,
  AGENT_LADDER_WITHOUT_ROWS,
  berlinToday,
  fitSnapshot,
  type AgentRung,
} from "@studium-autopilot/core";
import { MAX_SNAPSHOT_BYTES, sealSnapshot } from "@studium-autopilot/connector/client";
import type { AppSnapshot } from "../../state/store";
import { sleepFor, type Runtime } from "../runtime";
import { agentSnapshotOf } from "./agentInput";
import {
  clientOf,
  forgetLink,
  heard,
  holdSpaced,
  keychainOf,
  listingSent,
  problemOf,
  releaseSpaced,
  sameLink,
  sawCards,
  sawDeckDeletes,
  sawDecks,
  sawPages,
  sawPlan,
  setConnector,
  type SpacedWait,
} from "./common";
import { afterUpload, hashedContent, nextContact, spacingLeft } from "./contactPlan";
import { KEPT_WITHOUT_CONTACT_MS } from "./deps";

const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** What a send came to: `broken` when it threw on this device (the `app` problem); `done` for every answer and for nothing to send. */
export type SendResult = "done" | "broken";

const running = new WeakMap<Runtime, Promise<SendResult>>();

/** The send running now, if any (the store's `close` waits for it). */
export const runningSend = (rt: Runtime): Promise<SendResult> | null => running.get(rt) ?? null;

/** `first`: right after linking, the assistant's first call must find data. Never rejects. */
export function sendSnapshot(rt: Runtime, snapshot: AppSnapshot, first = false): Promise<SendResult> {
  const current = running.get(rt);
  if (current) return current;
  const run = send(rt, snapshot, first)
    .then(
      (): SendResult => "done",
      (error: unknown) => broken(rt, error),
    )
    .finally(() => running.delete(rt));
  running.set(rt, run);
  return run;
}

/**
 * A Lernplan change applied inside the server's minute after the last upload (`contactPlan.ts#spacingLeft`): `upload` runs once
 * that minute is over, if the app is still linked and in the foreground and the change hasn't gone up meanwhile, instead of
 * waiting for the next contact. One wait at a time; the upload itself still keeps the 12 a day and a 429's `retry-after`. The link
 * going or the app closing ends the wait without an upload (`cancelSpaced`).
 */
export function sendWhenSpaced(rt: Runtime, upload: (r: Runtime) => Promise<unknown>): void {
  const left = spacingLeft(rt.device.connector, rt.deps.clock.now());
  if (left === null) return;
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wake: (() => void) | undefined;
  const wait: SpacedWait = {
    cancel: () => {
      cancelled = true;
      if (timer !== undefined) clearTimeout(timer);
      wake?.();
    },
  };
  if (!holdSpaced(rt, wait)) return;
  const live = sameLink(rt);
  const slept = rt.deps.sleep
    ? sleepFor(rt)(left)
    : new Promise<void>((resolve) => {
        wake = resolve;
        timer = setTimeout(resolve, left);
      });
  void slept
    .then(async () => {
      // Free before the upload: a change its listing brings waits for the minute after it.
      releaseSpaced(rt, wait);
      if (!cancelled && live() && rt.deps.inForeground() && rt.device.connector.appliedAt !== null) await upload(rt);
    })
    .catch((error: unknown) => rt.deps.onError?.(error, "connector"));
}

async function broken(rt: Runtime, error: unknown): Promise<SendResult> {
  rt.deps.onError?.(error, "connector");
  if (rt.connector.linked) await setConnector(rt, { problem: "app" }).catch(() => undefined);
  return "broken";
}

async function send(rt: Runtime, snapshot: AppSnapshot, first: boolean): Promise<void> {
  const deps = rt.deps.connector;
  const client = clientOf(rt);
  if (!deps || !client || !rt.connector.linked || !snapshot.ready) return;
  // After every await: "Alle trennen und löschen" meanwhile must not be written over with what this link heard.
  const live = sameLink(rt);
  const link = await keychainOf(rt).link();
  if (!live()) return;
  if (!link) return forgetLink(rt);
  // A link at consent 3 sends the plan's chapter rows: the content hash covers all of them, the upload as many as seal small enough.
  const ladder = sawPlan(rt) ? AGENT_LADDER : AGENT_LADDER_WITHOUT_ROWS;
  const cards = { stats: sawDecks(rt), ids: sawDeckDeletes(rt), ahead: sawCards(rt) };
  const pages = sawPages(rt);
  const build = (rung: AgentRung) => agentSnapshotOf(snapshot, cards, rung, pages);
  const agent = build(ladder[0] as AgentRung);
  const hash = hex(await deps.sha256(deps.seal.utf8Encode(hashedContent(agent))));
  if (!live()) return;
  const now = rt.deps.clock.now();
  const today = berlinToday(rt.deps.clock);
  const contact = first ? "upload" : nextContact(rt.device.connector, now, today, hash);
  if (contact === "none") return;
  // Each word from the app keeps the link 30 more days on the server (its janitor counts from the last upload or heartbeat).
  const kept = { deletedAfter: now + KEPT_WITHOUT_CONTACT_MS };
  if (contact === "heartbeat") {
    const sent = listingSent(rt);
    const answer = await client.checked(link);
    if (!live()) return;
    if (answer.kind === "ok") return heard(rt, answer.value, sent, kept);
    if (answer.kind === "gone") return forgetLink(rt);
    if (answer.kind === "limited") return setConnector(rt, { waitUntil: now + answer.retryAfter * 1000 });
    return setConnector(rt, { problem: problemOf(answer) });
  }
  const seal = (built: typeof agent) => sealSnapshot(deps.seal, link.key, link.linkId, built);
  const { sealed } = await fitSnapshot(build, seal, ladder);
  if (!live()) return;
  if (sealed.length > MAX_SNAPSHOT_BYTES) return setConnector(rt, { problem: "too-large" });
  const sent = listingSent(rt);
  const answer = await client.upload(link, sealed);
  if (!live()) return;
  if (answer.kind === "ok")
    return heard(rt, answer.value, sent, { ...afterUpload(rt.device.connector, now, today, hash), ...kept });
  if (answer.kind === "gone") return forgetLink(rt);
  if (answer.kind === "limited") return setConnector(rt, { waitUntil: now + answer.retryAfter * 1000 });
  return setConnector(rt, { problem: problemOf(answer) });
}
