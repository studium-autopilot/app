/**
 * Which page the window shows: the built-in one, or an urgent fix of it that an earlier start downloaded (`store.ts`). Every start
 * asks once for a newer one, also when the page doesn't come up, and only the next start shows it. A build without a source
 * (`scripts/build.mjs`) asks nothing and has the built-in page alone.
 */
import type { WebContents } from "electron";
import { userAgent, type FetchLike } from "@studium-autopilot/uni";
import { checkPageUpdate } from "./check";
import { createPageStore, type Page, type PageStore } from "./store";

/** Where fixes come from, and the certificate they are signed for. */
export interface PageSource {
  site: string;
  certificate: string;
}

export interface PageLoaderDeps {
  source: PageSource | null;
  folder: string;
  builtIn: string;
  /** The app's version: a fix is made for exactly one. */
  version: string;
  fetch: FetchLike;
  log?(line: string): void;
}

/** A page that crashes this soon after it has drawn is taken for one that doesn't start. */
const STARTING_MS = 10_000;

export function createPageLoader({
  source,
  folder,
  builtIn,
  version,
  fetch,
  log = (line) => console.info(`Studium Autopilot: ${line}`),
}: PageLoaderDeps) {
  const trust = source && { certificate: source.certificate, runtime: `w${version}` };
  let store: PageStore | null = null;
  try {
    store = trust && createPageStore(folder, builtIn, trust);
  } catch {
    log("the folder for fixes of the page can't be used");
  }
  let shown: Page | null = null;
  let started = false;

  return {
    /** The fix's files for the protocol handler (`protocol.ts`), or null for the built-in page. */
    files: () => shown?.files ?? null,
    /** When the page shown was made, or null for the built-in one (Über die App). */
    madeAt: () => shown?.createdAt ?? null,

    async open(contents: Pick<WebContents, "on">, load: () => Promise<void>): Promise<void> {
      shown = (await store?.choose()) ?? null;
      if (shown) log(`shows fix ${shown.id} of the page`);
      contents.on("render-process-gone", (_event, { reason }) => {
        // Ended by the student or by Windows, not by the page.
        if (!shown || started || reason === "clean-exit" || reason === "killed") return;
        log(`fix ${shown.id} of the page ended (${reason}): the built-in page`);
        store?.failed(shown.id);
        shown = null;
        setImmediate(() => void load().catch(() => undefined));
      });
      void load().catch(() => undefined);
      if (source && trust && store)
        log(
          `fix of the page: ${await checkPageUpdate({ fetch, site: source.site, userAgent: userAgent(`${version}-windows`), trust, store })}`,
        );
    },

    /** The page says it has drawn its first screen. */
    drawn(): void {
      if (!shown) return;
      store?.drawn(shown.id);
      setTimeout(() => void (started = true), STARTING_MS).unref();
    },
  };
}
