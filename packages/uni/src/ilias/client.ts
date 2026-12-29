/**
 * The logged-in ILIAS client the crawl and the feeds build on. It tries every request with the cookies it has (on iOS a session
 * usually survives between runs, which saves the ~6 login requests) and logs in only when ILIAS answers with its login page.
 * Concurrent requests that hit the login page share one login; a client logs in at most twice, and after a failed login it
 * returns that attempt for every further request instead of trying again. Use one client per process for both crawl and feeds.
 */
import type { IsoDate, ProgrammeCatalog } from "@studium-autopilot/core";
import { IDP_HOST, ILIAS_ORIGIN, ILIAS_PATHS } from "../config";
import { readFailed, readOk, type Read } from "../html/read";
import { parseHtml, type ElementNode } from "../html/tree";
import { unavailableStatus, type Page, type Session, type Unavailable } from "../http/session";
import type { Urgency } from "../http/throttle";
import type { AbortSignalLike } from "../http/transport";
import { hostOf } from "../http/url";
import { loggedIn, type LoginAttempt, type LoginFailed } from "../login/attempt";
import { readCalendarFeedLink, readSubscriptionModalUrl } from "./calendar";
import type { ContainerItem } from "./items";
import { headerDescription, readContainer, type ContainerListing } from "./listing";
import { poolNodeOf, poolUrl, readMediaPool } from "./mediaPool";
import { readMemberships, type Memberships } from "./memberships";
import { downloadUrl, logoutUrl, nextPageUrl } from "./navigation";
import { classifyIliasPage } from "./pageKind";

export type ClientRead<T> = Read<T> | LoginFailed | Unavailable;

export interface ContainerTarget {
  /** The object's ref id; for a media pool folder, the pool's. */
  refId: string;
  /** ILIAS short type ("crs", "fold", "grp", "sess", "copa", "mep"; "mepfold" for a pool folder); decides the URL when none is given. */
  type: string;
  /** The item's own link from a listing, when known. Media pools always use their measured addresses. */
  url?: string | null;
  /** A media pool folder's id inside its pool (`mepfold`). */
  folderId?: string | null;
}

export type DownloadOutcome =
  /** `fileName`: from Content-Disposition (`filename*` preferred), else null. */
  | { kind: "ok"; bytes: number; sha256: string | null; contentType: string; url: string; fileName: string | null }
  /** Folders, links, interactive videos: nothing to download. */
  | { kind: "not-downloadable" }
  /** ILIAS answered with an HTML page instead of the file while the session was valid. */
  | { kind: "not-a-file"; status: number }
  | { kind: "no-access" }
  | { kind: "not-found" }
  | LoginFailed
  | Unavailable;

export interface IliasClientDeps {
  session: Session;
  /** Runs one login through the policy (`attemptLogin` with this session). */
  logIn: (session: Session, signal: AbortSignalLike | null) => Promise<LoginAttempt>;
  /** Berlin date for "Heute/Gestern" on pages. */
  today: () => IsoDate;
}

export interface IliasClient {
  memberships(signal?: AbortSignalLike | null, catalog?: ProgrammeCatalog): Promise<ClientRead<Memberships>>;
  container(target: ContainerTarget, signal?: AbortSignalLike | null): Promise<ClientRead<ContainerListing>>;
  /** The link to store for the ICS layer, or why there is none. */
  calendarFeedUrl(signal?: AbortSignalLike | null): Promise<ClientRead<string>>;
  download(
    item: ContainerItem,
    target: {
      destination: string;
      maxBytes: number;
      signal?: AbortSignalLike | null;
      urgency?: Urgency | undefined;
    },
  ): Promise<DownloadOutcome>;
  /** ILIAS logout link, then the service's cookies are cleared. Errors are ignored: the session expires anyway. */
  logOut(): Promise<void>;
}

type Fetched = { kind: "page"; page: Page; root: ElementNode } | Exclude<ClientRead<never>, { kind: "ok" }>;

const MAX_LOGINS = 2;
/** Pages of one pool table at most (203 objects in one folder at 10 rows per page would be 21). More reads as `unknown`. */
const MAX_POOL_PAGES = 30;
const LOGIN_PAGES = new Set(["ilias-login", "idp-login", "idp-rejected", "saml-post"]);

export function containerUrl(target: ContainerTarget): string {
  if (!/^\d+$/.test(target.refId)) throw new Error("containerUrl: ref id must be numeric");
  // Content pages answer HTTP 500 on the repository URL (measured 17.10.2026); their permalink works.
  if (target.type === "copa") return `${ILIAS_ORIGIN}/goto.php/copa/${target.refId}`;
  // A pool's permalink redirects to its root folder's view (measured 12.11.2026).
  if (target.type === "mep") return `${ILIAS_ORIGIN}/goto.php/mep/${target.refId}`;
  if (target.type === "mepfold") return poolUrl(ILIAS_ORIGIN, "listMedia", target.refId, target.folderId ?? "");
  if (target.type === "sess") return ILIAS_ORIGIN + ILIAS_PATHS.sessionInfo + target.refId;
  return ILIAS_ORIGIN + ILIAS_PATHS.repositoryObject + target.refId;
}

/** The target of a stored container, whose id is its ref id or a pool folder's `mep:<pool ref>:<folder id>`; null if it isn't. */
export function containerTarget(row: { id: string; type: string }): ContainerTarget | null {
  if (row.type !== "mepfold") return /^\d+$/.test(row.id) ? { refId: row.id, type: row.type } : null;
  const node = poolNodeOf(row.id);
  return node && { refId: node.poolRef, type: row.type, folderId: node.itemId };
}

function statusProblem(
  status: number,
  headers: Readonly<Record<string, string>>,
): Exclude<Fetched, { kind: "page" }> | null {
  const unavailable = unavailableStatus(status, headers, [429]);
  if (unavailable) return unavailable;
  if (status === 404) return readFailed("not-found", "status=404");
  if (status === 403) return readFailed("no-access", "status=403");
  return status >= 400 ? readFailed("unknown", `status=${status}`) : null;
}

/** A file this small gives its place back within seconds, even on a slow connection: a tap can wait for it (`Lane`). */
const SMALL_FILE_BYTES = 2_000_000;

/** The file name a download announces: RFC 6266 `filename*=UTF-8''…` first, then `filename="…"`; null without either. */
export function dispositionFileName(header: string): string | null {
  const extended = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header)?.[1]?.trim();
  if (extended) {
    try {
      return decodeURIComponent(extended.replace(/^"|"$/g, "")) || null;
    } catch {
      // a broken escape: fall back to the plain parameter
    }
  }
  const plain = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/.exec(header);
  return (plain?.[1] ?? plain?.[2] ?? "").trim() || null;
}

export function createIliasClient(deps: IliasClientDeps): IliasClient {
  const { session } = deps;
  if (session.service !== "ilias") throw new Error("createIliasClient: needs an ILIAS session");
  let logins = 0;
  let generation = 0;
  let pending: Promise<LoginAttempt> | null = null;
  let failed: LoginAttempt | null = null;

  /** "retry" once logged in (by this or a concurrent request), "exhausted" after two logins, else the failed attempt. */
  async function ensureLogin(
    seen: number,
    signal: AbortSignalLike | null,
  ): Promise<"retry" | "exhausted" | LoginAttempt> {
    if (failed) return failed;
    if (generation !== seen) return "retry";
    if (!pending) {
      if (logins >= MAX_LOGINS) return "exhausted";
      logins++;
      pending = deps.logIn(session, signal).then((attempt) => {
        if (loggedIn(attempt)) generation++;
        // A server or network that failed (eduVPN off, a timeout, an abort) says nothing about the login: a later request may
        // try again, up to `MAX_LOGINS`. Every other failure holds for the client's life.
        else if (!(attempt.kind === "done" && attempt.outcome.kind === "unavailable")) failed = attempt;
        return attempt;
      });
      pending.then(
        () => (pending = null),
        () => (pending = null),
      );
    }
    const attempt = await pending;
    return loggedIn(attempt) ? "retry" : attempt;
  }

  async function fetchIlias(url: string, signal: AbortSignalLike | null): Promise<Fetched> {
    for (;;) {
      if (failed) return { kind: "login-failed", attempt: failed };
      const seen = generation;
      const page = await session.fetchPage({ url, signal });
      const problem = statusProblem(page.status, page.headers);
      if (problem) return problem;
      const root = parseHtml(page.body);
      if (!LOGIN_PAGES.has(classifyIliasPage(root, page.url))) return { kind: "page", page, root };
      const next = await ensureLogin(seen, signal);
      if (next === "retry") continue;
      if (next === "exhausted") return { kind: "page", page, root }; // the reader reports "login"
      return { kind: "login-failed", attempt: next };
    }
  }

  /**
   * A pool's root or one of its folders, page by page through the table's own navigation: each page must continue where the
   * last one stopped and report the same total, and the rows read must be that total, else the listing is `unknown`.
   */
  async function poolListing(
    target: ContainerTarget,
    signal: AbortSignalLike | null,
  ): Promise<ClientRead<ContainerListing>> {
    const folderId = target.type === "mepfold" ? (target.folderId ?? null) : null;
    const items: ContainerItem[] = [];
    let total: number | null = null;
    let url = containerUrl(target);
    let description = "";
    for (let page = 1; ; page++) {
      const fetched = await fetchIlias(url, signal);
      if (fetched.kind !== "page") return fetched;
      // A pool folder's page shows the pool's header, not the folder's.
      if (page === 1 && target.type === "mep") description = headerDescription(fetched.root);
      const read = readMediaPool(fetched.root, fetched.page.url, { refId: target.refId, folderId });
      if (read.kind !== "ok") return read;
      const { rows, next, permalink } = read.value;
      const broken = () => readFailed("unknown", `${read.signature};pool=pages`);
      if (rows === null ? page > 1 : rows.from !== items.length + 1 || (total !== null && rows.total !== total))
        return broken();
      total = rows?.total ?? 0;
      items.push(...read.value.items);
      if (rows === null || rows.to >= rows.total) {
        if (items.length !== total || new Set(items.map((item) => item.id)).size !== total) return broken();
        return readOk({ permalink, items, description, page: [] }, read.signature);
      }
      if (!next || page >= MAX_POOL_PAGES || !session.isAllowed(next))
        return readFailed("unknown", `${read.signature};pool=next`);
      url = next;
    }
  }

  async function calendarFeedUrl(signal: AbortSignalLike | null): Promise<ClientRead<string>> {
    const calendar = await fetchIlias(ILIAS_ORIGIN + ILIAS_PATHS.calendar, signal);
    if (calendar.kind !== "page") return calendar;
    const modal = readSubscriptionModalUrl(calendar.root, calendar.page.url);
    if (modal.kind !== "ok") return modal;
    if (!session.isAllowed(modal.value)) return readFailed("unknown", `${modal.signature};blocked=modal`);
    const dialog = await fetchIlias(modal.value, signal);
    return dialog.kind === "page" ? readCalendarFeedLink(dialog.root, dialog.page.url) : dialog;
  }

  return {
    async memberships(signal = null, catalog?: ProgrammeCatalog) {
      const fetched = await fetchIlias(ILIAS_ORIGIN + ILIAS_PATHS.memberships, signal);
      return fetched.kind === "page" ? readMemberships(fetched.root, fetched.page.url, catalog) : fetched;
    },

    async container(target, signal = null) {
      if (target.type === "mep" || target.type === "mepfold") return poolListing(target, signal);
      let fetched = await fetchIlias(target.url ?? containerUrl(target), signal);
      for (let hop = 0; hop < 3 && fetched.kind === "page"; hop++) {
        const next = nextPageUrl(fetched.root, fetched.page.url);
        if (!next || next === fetched.page.url || !session.isAllowed(next)) break;
        fetched = await fetchIlias(next, signal);
      }
      if (fetched.kind !== "page") return fetched;
      return readContainer(fetched.root, fetched.page.url, { today: deps.today(), refId: target.refId });
    },

    calendarFeedUrl: (signal = null) => calendarFeedUrl(signal),

    async download(item, target) {
      const url = downloadUrl(item);
      if (!url) return { kind: "not-downloadable" };
      const signal = target.signal ?? null;
      for (let attempt = 0; ; attempt++) {
        if (failed) return { kind: "login-failed", attempt: failed };
        const seen = generation;
        const response = await session.download({
          url,
          lane: item.size !== null && item.size <= SMALL_FILE_BYTES ? "file" : "bulk",
          urgency: target.urgency,
          destination: target.destination,
          maxBytes: target.maxBytes,
          signal,
        });
        const problem = statusProblem(response.status, response.headers);
        if (problem?.kind === "unavailable") return problem;
        if (problem)
          return problem.kind === "not-found" || problem.kind === "no-access"
            ? { kind: problem.kind }
            : { kind: "not-a-file", status: response.status };
        const contentType = response.headers["content-type"] ?? "";
        const pageExpected = item.extension === "html" || item.extension === "htm";
        // An HTML file is expected as a page, but not as ILIAS's login page or the IdP's: that is an expired session.
        const atLogin = hostOf(response.url) === IDP_HOST || /\/(?:shib_)?login\.php(?:[?#]|$)/i.test(response.url);
        if (!/text\/html/i.test(contentType) || (pageExpected && !atLogin)) {
          const fileName = dispositionFileName(response.headers["content-disposition"] ?? "");
          return {
            kind: "ok",
            bytes: response.bytes,
            sha256: response.sha256,
            contentType,
            url: response.url,
            fileName,
          };
        }
        // A page instead of the file: if the session expired, the probe logs in again and the download is retried once.
        const probe = await fetchIlias(ILIAS_ORIGIN + ILIAS_PATHS.dashboard, signal);
        if (probe.kind === "login-failed" || probe.kind === "unavailable") return probe;
        if (generation === seen || attempt > 0) return { kind: "not-a-file", status: response.status };
      }
    },

    async logOut() {
      try {
        const page = await session.fetchPage({ url: ILIAS_ORIGIN + ILIAS_PATHS.dashboard });
        const link = logoutUrl(parseHtml(page.body), page.url);
        if (link && session.isAllowed(link)) await session.fetchPage({ url: link });
      } catch {
        // The ILIAS session ends on its own; the cookies go below either way.
      } finally {
        await session.clearCookies();
        logins = 0;
        failed = null;
        generation++;
      }
    },
  };
}
