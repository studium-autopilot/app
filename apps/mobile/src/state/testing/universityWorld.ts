/**
 * Test support, imported only by tests: a semester at the fake university, for measuring how long a refresh takes. The store runs
 * unchanged on it (its transport, cookie jar, throttles, SQLite), on virtual time: every hop waits its server's latency, and bodies
 * share one link's bandwidth, so requests at once overlap and compete as on a phone. ILIAS wants a session and hands one out
 * through the real login's hops; `forgetSessions` ends it, as a night does.
 */
import idpForm from "../../../../../packages/uni/fixtures/ilias-login/idp-form.html?raw";
import samlForm from "../../../../../packages/uni/fixtures/ilias-login/saml-post.html?raw";
import almaFeed from "../../../../../packages/uni/fixtures/ics/alma-timetable.ics?raw";
import iliasFeed from "../../../../../packages/uni/fixtures/ics/ilias-calendar.ics?raw";
import loginPage from "../../../../../packages/uni/fixtures/ilias-pages/ilias-login.html?raw";
import { route, type FakeIlias } from "../../../../../packages/uni/src/documents/fakeIlias";
import { containerPage, membershipsPage, type PageItem } from "../../../../../packages/uni/src/documents/testingPages";
import {
  createFakeTransport,
  html,
  redirect,
  type FakeReply,
  type SentRequest,
} from "../../../../../packages/uni/src/http/fakeTransport";
import type { VirtualTime } from "../../../../../packages/uni/src/http/virtualTime";
import { UniError, type Transport } from "@studium-autopilot/uni";
import type { AppFileSystem } from "../../native/files";

export const ILIAS = "https://ovidius.uni-tuebingen.de";
const IDP = "https://idp.uni-tuebingen.de/idp/profile/SAML2/Redirect/SSO";
export const ALMA_FEED =
  "https://alma.uni-tuebingen.de/alma/pages/cm/exa/timetable/individualTimetableCalendarExport.faces?user=u&hash=h";
export const ILIAS_FEED = `${ILIAS}/calendar.php?client_id=pr02&token=t`;

/** A network and the servers behind it. Milliseconds to the first byte per hop, and the link's bytes per second. */
export interface Network {
  page: number;
  file: number;
  login: number;
  alma: number;
  central: number;
  bytesPerSecond: number;
}

/** ILIAS's 800 ms a page is what 142 listings one after another took on 14.12.2026 (114 s); the rest is set around it. */
export const WIFI: Network = {
  page: 800,
  file: 300,
  login: 350,
  alma: 700,
  central: 150,
  bytesPerSecond: 5_000_000,
};
/** A crowded lecture hall or a train: every answer 1.2 s later, 150 KB/s. */
export const SLOW: Network = {
  page: 2000,
  file: 1500,
  login: 1550,
  alma: 1900,
  central: 1350,
  bytesPerSecond: 150_000,
};

/** One request as the servers saw it. */
export interface Asked {
  at: number;
  done: number;
  host: "ilias" | "idp" | "alma" | "central";
  kind: "page" | "file" | "login" | "feed" | "central";
  /** The object's ref id, "" when it has none. */
  ref: string;
}

export interface UniversityWorld {
  transport: Transport;
  centralGet(url: string): Promise<{ status: number; bytes: Uint8Array }>;
  asked: Asked[];
  network: Network;
  /** Alma's timetable and ILIAS's calendar feed as they answer now (`addToFeed`). */
  feeds: { alma: string; ilias: string };
  /** No connection at all: every request fails at once. */
  offline: boolean;
  /** Fails a file transfer this often (0–1), after half its bytes. */
  lossy: number;
  forgetSessions(): void;
  /** A teacher uploads a file into a folder. */
  upload(folder: string, file: { ref: string; title: string; bytes?: number }): void;
}

/** `feed` with one more event at 14:00 of `day` ("20261116"). */
export const addToFeed = (feed: string, uid: string, summary: string, day: string, url: string): string =>
  feed.replace(
    "END:VCALENDAR",
    [
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `SUMMARY:${summary}`,
      `DTSTART;TZID=Europe/Berlin:${day}T140000`,
      `DTEND;TZID=Europe/Berlin:${day}T160000`,
      `URL;VALUE=URI:${url}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n"),
  );

const DATE = "12. Okt 2026, 09:31";
const FILE_BYTES = 800_000;
const CHUNK_BYTES = 200_000;

interface Folder {
  type: string;
  items: PageItem[];
}

/** Courses of 6 folders with a folder each and 6 sessions: 19 pages and 84 files a course. */
function semester(courses: readonly number[]): { folders: Map<string, Folder>; files: string[] } {
  const folders = new Map<string, Folder>();
  const files: string[] = [];
  const file = (ref: string): PageItem => {
    files.push(ref);
    return { ref, type: "file", title: `Unterlage ${ref}`, props: ["pdf", "800 KB", DATE] };
  };
  for (const course of courses) {
    const root: PageItem[] = [];
    for (let f = 0; f < 6; f++) {
      const folder = String(course + 10 + f);
      const below = String(course + 100 + f);
      root.push({ ref: folder, type: "fold", title: `Ordner ${folder}` });
      folders.set(folder, {
        type: "fold",
        items: [
          { ref: below, type: "fold", title: `Unterordner ${below}` },
          ...Array.from({ length: 8 }, (_, i) => file(`${folder}${i}`)),
        ],
      });
      folders.set(below, { type: "fold", items: Array.from({ length: 4 }, (_, i) => file(`${below}${i}`)) });
    }
    for (let s = 0; s < 6; s++) {
      const session = String(course + 200 + s);
      root.push({ ref: session, type: "sess", title: `Vorlesung ${session}`, props: ["Material: 2"] });
      folders.set(session, { type: "sess", items: [file(`${session}0`), file(`${session}1`)] });
    }
    folders.set(String(course), { type: "crs", items: root });
  }
  return { folders, files };
}

/** `files`: where the app keeps its downloads; `time`: the clock the store runs on. */
export function universityWorld(
  time: VirtualTime,
  files: AppFileSystem,
  network: Network,
  courses: number,
): UniversityWorld {
  const roots = Array.from({ length: courses }, (_, index) => 1000 + index * 1000);
  const { folders, files: refs } = semester(roots);
  const sizes = new Map(refs.map((ref) => [ref, FILE_BYTES]));
  const ilias: FakeIlias = { pages: new Map(), files: new Map(), intercept: null, latencyMs: 0 };
  const draw = (id: string) => {
    const folder = folders.get(id);
    if (folder) ilias.pages.set(id, containerPage(id, folder.type, folder.items));
  };
  ilias.pages.set(
    "memberships",
    membershipsPage(roots.map((ref, i) => ({ ref: String(ref), type: "crs", title: `B1${i}0 Kurs ${i}` }))),
  );
  for (const id of folders.keys()) draw(id);
  for (const ref of refs) ilias.files.set(ref, `%PDF|${ref}`);

  let sessions = 0;
  let linkFreeAt = 0;
  let losses = 0;
  const world: UniversityWorld = {
    asked: [],
    network,
    feeds: { alma: almaFeed, ilias: iliasFeed },
    offline: false,
    lossy: 0,
    forgetSessions: () => void sessions++,
    upload(folder, { ref, title, bytes = FILE_BYTES }) {
      folders.get(folder)?.items.push({ ref, type: "file", title, props: ["pdf", `${bytes / 1000} KB`, DATE] });
      sizes.set(ref, bytes);
      ilias.files.set(ref, `%PDF|${ref}`);
      draw(folder);
    },
    transport: undefined as unknown as Transport,
    centralGet: async () => {
      if (world.offline) throw new Error("offline");
      const at = time.clock.now();
      await answer(world.network.central, 2_000);
      world.asked.push({ at, done: time.clock.now(), host: "central", kind: "central", ref: "" });
      return {
        status: 200,
        bytes: new TextEncoder().encode(
          JSON.stringify({ schema: 1, erstellt: "2026-11-09", dateien: {}, pause: false }),
        ),
      };
    },
  };
  /** One answer: its server's time, then its bytes over the link, chunk by chunk in turn with every other running answer. */
  const answer = async (latency: number, bytes: number) => {
    await time.sleep(latency);
    for (let left = bytes; left > 0; left -= CHUNK_BYTES) {
      const took = (Math.min(left, CHUNK_BYTES) / world.network.bytesPerSecond) * 1000;
      linkFreeAt = Math.max(linkFreeAt, time.clock.now()) + took;
      await time.sleep(linkFreeAt - time.clock.now());
    }
  };

  const login = (request: SentRequest, path: string): FakeReply | null => {
    if (path === "/shib_login.php") return redirect(`${IDP}?execution=e1s1`);
    if (request.url.startsWith(IDP)) return html(request.method === "POST" ? samlForm : idpForm);
    if (path === "/Shibboleth.sso/SAML2/POST")
      return redirect(`${ILIAS}/ilias.php?baseClass=ilDashboardGUI&cmd=show`, 302, {
        setCookies: [`sess=${sessions}; Path=/; Secure`],
      });
    return null;
  };

  const inner = createFakeTransport(async (request) => {
    if (world.offline) throw new Error("offline");
    const at = time.clock.now();
    const { host, pathname: path, searchParams } = new URL(request.url);
    const asked = (kind: Asked["kind"], ref = "") =>
      world.asked.push({
        at,
        done: time.clock.now(),
        host: host.startsWith("alma") ? "alma" : host.startsWith("idp") ? "idp" : "ilias",
        kind,
        ref,
      });
    if (host.startsWith("alma")) {
      await answer(world.network.alma, 60_000);
      asked("feed");
      return path.includes("CalendarExport") ? { status: 200, body: world.feeds.alma } : { status: 503, body: "" };
    }
    const signingIn = login(request, path);
    if (signingIn) {
      await answer(world.network.login, 10_000);
      asked("login");
      return signingIn;
    }
    if (path === "/calendar.php") {
      await answer(world.network.page, 40_000);
      asked("feed");
      return { status: 200, body: world.feeds.ilias };
    }
    const ref = searchParams.get("ref_id") ?? /\/(\d+)$/.exec(path)?.[1] ?? "";
    if (!request.cookies.includes(`sess=${sessions}`)) {
      await answer(world.network.page, 20_000);
      asked("login");
      return html(loginPage);
    }
    if (searchParams.get("cmd") === "sendfile") {
      const bytes = sizes.get(ref) ?? 0;
      // Every n-th transfer breaks, so a run repeats exactly.
      const breaks = world.lossy > 0 && ++losses % Math.round(1 / world.lossy) === 0;
      await answer(world.network.file, breaks ? bytes / 2 : bytes);
      asked("file", ref);
      if (breaks) throw new Error("connection lost");
      return route(ilias, request);
    }
    await answer(world.network.page, 150_000);
    asked("page", ref);
    return route(ilias, request);
  });

  world.transport = {
    text: (request) => inner.text(request),
    async download(request) {
      const response = await inner.download(request);
      const body = inner.files.get(request.destination);
      if (body === undefined) throw new UniError("network", { host: new URL(request.url).host });
      await files.writeBytes(request.destination, new TextEncoder().encode(body));
      return response;
    },
    clearCookies: (hosts) => inner.clearCookies(hosts),
  };
  return world;
}
