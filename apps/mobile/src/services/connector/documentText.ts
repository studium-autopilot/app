/**
 * The documents' text for the student's assistant (docs/connector.md › Document text), part of the connector from consent 5
 * (Philip, 28.11.2026: whoever links an assistant opted in already): the app builds the text pack from its search index (the page
 * text of every downloaded ILIAS PDF the index holds, newest download first, within 3 MB), seals it under the link's K and puts
 * it on the connector, which offers the link's assistants `search_documents` and `read_document`. Only in the foreground (building a
 * semester's pack takes seconds and the upload megabytes): after the search index took a refresh's downloads, and at the check-in,
 * when the documents changed since the last pack the server took, at most every hour and four times a Berlin day. It goes with the
 * link (Alle trennen und löschen, the server's 30 days). One run at a time; a failure is the Daten line's and never fails a refresh
 * or the snapshot's upload.
 */
import { berlinToday } from "@studium-autopilot/core";
import { buildTextPack, type TextSource } from "@studium-autopilot/connector/client";
import { mirrorCandidates, type MirrorCandidate } from "@studium-autopilot/uni";
import type { DocumentTextValues } from "../../data/deviceRepo";
import type { Runtime } from "../runtime";
import { clientOf, forgetLink, keychainOf, sameLink, sawText, setConnector } from "./common";

/** The app's own spacing and daily cap; the server's are 10 minutes and 6 (docs/connector.md › Document text › Limits). */
export const TEXT_SPACING_MS = 3_600_000;
export const TEXT_UPLOADS_A_DAY = 4;

const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

const setText = (rt: Runtime, patch: Partial<DocumentTextValues>) =>
  setConnector(rt, { text: { ...rt.device.connector.text, ...patch } });

/** The place in the student's folder as the assistant reads it, without `Documents/`. */
const shownPath = (path: string) => path.replace(/^Documents\//, "");

/**
 * The downloaded ILIAS files the search index has text of, newest download first (the pack keeps the newest when it must leave
 * some out), and their content hash: whatever changes the pack changes it (a new version, a file renamed or moved in ILIAS). The
 * student's own files aren't among them (`mirrorCandidates` reads the sync's rows only).
 */
async function indexedDocuments(
  rt: Runtime,
  sha256: (bytes: Uint8Array) => Promise<Uint8Array>,
): Promise<{ documents: MirrorCandidate[]; hash: string }> {
  const versions = await rt.docs.search.versions();
  const documents = (await mirrorCandidates(rt.docs.store))
    .filter((candidate) => versions.has(candidate.id))
    .sort((a, b) => b.downloadedAt - a.downloadedAt || (a.id < b.id ? -1 : 1));
  const content = JSON.stringify(
    documents.map((document) => [
      document.id,
      versions.get(document.id),
      document.path,
      document.title,
      document.moduleCode,
      document.changed,
    ]),
  );
  return { documents, hash: hex(await sha256(new TextEncoder().encode(content))) };
}

/** Whether a pack is due: changed since the last the server took, and within the app's spacing, its cap and the server's wait. */
export function textDue(text: DocumentTextValues, hash: string, now: number, today: string): boolean {
  if (text.hash === hash) return false;
  if (text.waitUntil !== null && now < text.waitUntil) return false;
  if (text.sentAt !== null && now - text.sentAt < TEXT_SPACING_MS) return false;
  return !(text.day === today && text.uploads >= TEXT_UPLOADS_A_DAY);
}

const running = new WeakMap<Runtime, Promise<void>>();

/** The pack being sent, if any (the store's `close` waits for it). */
export const runningText = (rt: Runtime): Promise<void> | null => running.get(rt) ?? null;

/** The pack, if one is due. Never rejects; the screens hear of the outcome. */
export function sendDocumentText(rt: Runtime): Promise<void> {
  const current = running.get(rt);
  if (current) return current;
  const run = sendText(rt)
    .catch(async (error: unknown) => {
      rt.deps.onError?.(error, "connector");
      if (rt.connector.linked) await setText(rt, { problem: "app" }).catch(() => undefined);
    })
    .finally(() => {
      running.delete(rt);
      // Started without waiting (after linking, after indexing): the Daten line hears of it here.
      rt.changed();
    });
  running.set(rt, run);
  return run;
}

async function sendText(rt: Runtime): Promise<void> {
  const deps = rt.deps.connector;
  const client = clientOf(rt);
  if (!deps || !client || !rt.connector.linked || !sawText(rt) || !rt.deps.inForeground() || !rt.uni.login.stored)
    return;
  // After every await: "Alle trennen und löschen" meanwhile must not be written over with what this link heard.
  const live = sameLink(rt);
  // The index may still be taking a refresh's downloads: the pack waits for them rather than going without and an hour later.
  if (rt.docs.indexing) await rt.docs.indexing;
  const { documents, hash } = await indexedDocuments(rt, deps.sha256);
  const { text } = rt.device.connector;
  const now = rt.deps.clock.now();
  const today = berlinToday(rt.deps.clock);
  if (!live() || !textDue(text, hash, now, today)) return;
  const link = await keychainOf(rt).link();
  if (!live()) return;
  if (!link) return forgetLink(rt);
  const sources: TextSource[] = [];
  for (const document of documents) {
    const pages = await rt.docs.search.allPages(document.id);
    sources.push({
      id: document.id,
      module: document.moduleCode,
      title: document.title,
      path: shownPath(document.path),
      changed: document.changed,
      pages,
    });
  }
  // Signed out, or the documents changed, while their pages were read: nothing goes, the next run builds the pack anew.
  if (!rt.uni.login.stored || (await indexedDocuments(rt, deps.sha256)).hash !== hash) return;
  const built = await buildTextPack(deps.seal, link.key, link.linkId, sources, { built: now });
  // The link may have gone while the pack was built (Alle trennen und löschen).
  if (!live()) return;
  if (built === null) return setText(rt, { problem: "too-large" });
  const answer = await client.putText(link, built.bytes);
  if (!live()) return;
  const counted = { day: today, uploads: (text.day === today ? text.uploads : 0) + 1 };
  if (answer.kind === "ok") {
    return setText(rt, {
      ...counted,
      hash,
      sentAt: now,
      at: answer.value.at,
      documents: built.documents,
      left: built.left,
      bytes: built.bytes.length,
      waitUntil: null,
      problem: null,
    });
  }
  if (answer.kind === "gone") return forgetLink(rt);
  if (answer.kind === "limited") return setText(rt, { waitUntil: now + answer.retryAfter * 1000 });
  if (answer.kind === "offline") return setText(rt, { problem: "offline" });
  // A server without text storage yet: asked again in a day, not at every refresh.
  if (answer.status === 503 && answer.error === "text_off")
    return setText(rt, { problem: "off", waitUntil: now + 86_400_000 });
  return setText(rt, { ...counted, problem: answer.status === 413 ? "too-large" : "server" });
}
