/**
 * For the daily completeness scan on the server (fleet `oracle/uni-abgleich-vollstaendigkeit.md`), never the app: every ILIAS
 * and Alma page the canary reads, both calendar feeds, and what the readers made of them, side by side, so the scan can find
 * what a page shows but a reader missed. Raw pages hold names, titles and tokens: folders are 0700, files 0600, one folder per
 * source that the next run replaces and the scan deletes after checking; nothing of it reaches the hint file or a log. Pages of
 * the IdP and anything carrying a SAML response or a password field are never kept.
 */
import { chmod, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { TextResponse, Transport } from "../src/index";

export type KeepSource = "kanarie-ilias" | "kanarie-alma" | "kanarie-feeds";

export interface Keep {
  /** The transport to use: it passes everything through and keeps ILIAS and Alma pages. */
  transport: Transport;
  /** What the next pages belong to ("crs:123", "memberships"), so the scan pairs each page with its reader result. */
  label(next: string): void;
  result(source: KeepSource, entry: unknown): void;
  file(source: KeepSource, name: string, text: string): Promise<void>;
  /** Writes the results and replaces each source's folder from the last run. */
  finish(): Promise<void>;
}

const HOSTS: Readonly<Record<string, KeepSource>> = {
  "ovidius.uni-tuebingen.de": "kanarie-ilias",
  "alma.uni-tuebingen.de": "kanarie-alma",
};
/** Query parameters that name a page; the rest (tokens, view state) is dropped from the index. */
const NAMING = ["baseClass", "cmdClass", "cmd", "ref_id", "target", "_flowId"];

async function privateDir(path: string): Promise<void> {
  await mkdir(path, { recursive: true, mode: 0o700 });
  await chmod(path, 0o700);
}

async function privateFile(path: string, text: string): Promise<void> {
  await writeFile(path, text, { mode: 0o600 });
}

export function createKeep(dir: string, inner: Transport, clock: { now(): number }): Keep {
  const staging = (source: KeepSource) => join(dir, `.${source}.neu`);
  const started = new Set<KeepSource>();
  const pages: Record<KeepSource, { n: number; label: string; page: string; status: number }[]> = {
    "kanarie-ilias": [],
    "kanarie-alma": [],
    "kanarie-feeds": [],
  };
  const results: Record<KeepSource, unknown[]> = { "kanarie-ilias": [], "kanarie-alma": [], "kanarie-feeds": [] };
  let label = "";

  async function begin(source: KeepSource): Promise<void> {
    if (started.has(source)) return;
    started.add(source);
    await rm(staging(source), { recursive: true, force: true });
    await privateDir(join(staging(source), "roh"));
    await privateDir(join(staging(source), "ergebnis"));
  }

  async function keepPage(response: TextResponse): Promise<void> {
    const url = new URL(response.url);
    const source = HOSTS[url.host];
    if (
      !source ||
      !/html/i.test(response.headers["content-type"] ?? "") ||
      /SAMLResponse|j_password/.test(response.body)
    )
      return;
    await begin(source);
    const n = pages[source].length + 1;
    const naming = NAMING.flatMap((key) => {
      const value = url.searchParams.get(key);
      return value ? [`${key}=${value}`] : [];
    });
    pages[source].push({
      n,
      label,
      page: `${url.pathname}${naming.length ? `?${naming.join("&")}` : ""}`,
      status: response.status,
    });
    await privateFile(join(staging(source), "roh", `${String(n).padStart(4, "0")}.html`), response.body);
  }

  return {
    transport: {
      async text(request) {
        const response = await inner.text(request);
        await keepPage(response);
        return response;
      },
      download: (request) => inner.download(request),
      clearCookies: (hosts) => inner.clearCookies(hosts),
    },
    label: (next) => void (label = next),
    result: (source, entry) => void results[source].push(entry),
    async file(source, name, text) {
      await begin(source);
      await privateFile(join(staging(source), "roh", name), text);
    },
    async finish() {
      await privateDir(dir);
      for (const source of started) {
        const folder = staging(source);
        await privateFile(join(folder, "ergebnis", "index.json"), `${JSON.stringify(pages[source], null, 1)}\n`);
        await privateFile(join(folder, "ergebnis", "ergebnis.json"), `${JSON.stringify(results[source], null, 1)}\n`);
        await privateFile(
          join(folder, "quelle.json"),
          `${JSON.stringify({ skript: "kanarie", abgelegt: new Date(clock.now()).toISOString() })}\n`,
        );
        await rm(join(dir, source), { recursive: true, force: true });
        await rename(folder, join(dir, source));
      }
    },
  };
}
