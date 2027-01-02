/**
 * Asks once for an urgent fix of the page and downloads it; the next window shows it (`store.ts`). One address, built from the
 * app's own version, over HTTPS without redirects; only files the built-in page doesn't have. A cut download goes on at the
 * next start with what is missing. No number of the installation and nothing about the student goes along.
 */
import type { FetchLike } from "@studium-autopilot/uni";
import { readCapped } from "../central";
import { MANIFEST_MAX_BYTES, readManifest, type Trust } from "./manifest";
import type { PageStore } from "./store";

/** What one fix may download together: the whole export is about 12 MB. */
const DOWNLOAD_MAX_BYTES = 30 * 1024 * 1024;
const MANIFEST_TIMEOUT_MS = 15_000;
const FILE_TIMEOUT_MS = 120_000;

export interface PageUpdateDeps {
  fetch: FetchLike;
  /** Where the updates are: `https://…`, without a slash at the end. */
  site: string;
  userAgent: string;
  trust: Trust;
  store: PageStore;
}

/**
 * `none`: nothing published for this version; `kept`: nothing newer that this PC may take; `ready`: a new package is whole;
 * `refused`: what came isn't ours or too large; `failed`: no answer or a broken download.
 */
export type PageUpdateResult = "none" | "kept" | "ready" | "refused" | "failed";

export async function checkPageUpdate({
  fetch,
  site,
  userAgent,
  trust,
  store,
}: PageUpdateDeps): Promise<PageUpdateResult> {
  const base = `${site}/runtime-${trust.runtime}`;
  const get = async (url: string, maxBytes: number, timeoutMs: number) => {
    const response = await fetch(url, {
      method: "GET",
      headers: { accept: "*/*", "user-agent": userAgent },
      body: null,
      redirect: "manual",
      credentials: "omit",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status !== 200) {
      await response.body?.cancel().catch(() => undefined);
      return { status: response.status, bytes: null, signature: "" };
    }
    const bytes = await readCapped(response, new URL(url).host, maxBytes);
    return { status: 200, bytes, signature: response.headers.get("expo-signature") ?? "" };
  };
  try {
    const answer = await get(`${base}/manifest.json`, MANIFEST_MAX_BYTES, MANIFEST_TIMEOUT_MS);
    if (!answer.bytes) return answer.status === 404 ? "none" : "failed";
    const signed = { text: Buffer.from(answer.bytes).toString("utf8"), signature: answer.signature };
    const manifest = readManifest(signed, trust);
    if (!manifest) return "refused";
    const missing = await store.missing(manifest);
    if (!missing) return "kept";
    if (missing.reduce((sum, file) => sum + file.size, 0) > DOWNLOAD_MAX_BYTES) return "refused";
    for (const file of missing) {
      const path = file.path.split("/").map(encodeURIComponent).join("/");
      const { bytes } = await get(`${base}/${manifest.id}/${path}`, file.size, FILE_TIMEOUT_MS);
      if (!bytes || !(await store.keep(file, bytes))) return "failed";
    }
    return store.complete(manifest.id, signed) ? "ready" : "kept";
  } catch {
    return "failed";
  }
}
