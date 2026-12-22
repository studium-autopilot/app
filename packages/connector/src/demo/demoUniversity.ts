/**
 * The demo student's university as the app reads it, through the demo transport and the real uni clients: sign in, the
 * memberships, the ILIAS calendar feed, the Alma timetable feed before and after the demo's exceptions (revision 1, then 2),
 * and each ILIAS object's module from a walk of the courses, as the document crawl gives it (`objectModules`).
 */
import {
  berlinToday,
  type Clock,
  type IsoDate,
  type ModuleCode,
  type ProgrammeCatalog,
  type Timetable,
} from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import {
  INITIAL_LOGIN_STATE,
  almaPasswordLogin,
  almaTimetable,
  attemptLogin,
  createAlma,
  createIliasClient,
  createRunQueue,
  createSession,
  iliasCalendar,
  shibbolethPasswordLogin,
  verifyCredentials,
  type ContainerItem,
  type Credentials,
  type IliasCalendarResult,
  type LoginState,
  type LoginStateStore,
  type Memberships,
  type Throttle,
} from "@studium-autopilot/uni";

export interface DemoUniversity {
  memberships: Memberships;
  calendar: Extract<IliasCalendarResult, { kind: "calendar" }>;
  /** The Alma timetable as first read, and as read after Alma's changes of the shown week. */
  almaBefore: Timetable;
  alma: Timetable;
  /** ILIAS ref → module, for every object under a course with a module. */
  modules: ReadonlyMap<string, ModuleCode>;
}

const noThrottle: Throttle = { acquire: async () => () => undefined };

function ok<T>(read: { kind: string; value?: T }, what: string): T {
  if (read.kind !== "ok" || read.value === undefined) throw new Error(`Demo university: ${what} (${read.kind})`);
  return read.value;
}

const descends = (item: ContainerItem) =>
  (item.kind === "folder" || item.kind === "session") &&
  item.member !== false &&
  item.refId !== null &&
  item.url !== null;

export async function readDemoUniversity(
  clock: Clock,
  until: IsoDate,
  catalog?: ProgrammeCatalog,
): Promise<DemoUniversity> {
  const transport = createDemoTransport({ clock, documentRevision: 1 });
  let state: LoginState = INITIAL_LOGIN_STATE;
  const store: LoginStateStore = { load: async () => state, save: async (next) => void (state = next) };
  const credentials: Credentials = { username: "demo", readPassword: async () => "demo" };
  const session = (service: "ilias" | "alma") =>
    createSession({ service, transport, throttle: noThrottle, userAgent: "studium-autopilot-connector-demo" });
  const iliasSession = session("ilias");
  const login = shibbolethPasswordLogin(credentials);
  const client = createIliasClient({
    session: iliasSession,
    today: () => berlinToday(clock),
    logIn: (one, signal) => attemptLogin({ login, session: one, store, clock, trigger: "background", signal }),
  });
  const almaSession = session("alma");
  const alma = createAlma({
    session: almaSession,
    logIn: (one, signal) =>
      attemptLogin({ login: almaPasswordLogin(credentials), session: one, store, clock, trigger: "user", signal }),
    runs: createRunQueue(),
  });
  await verifyCredentials({ login, session: iliasSession, store, clock });

  const memberships = ok(await client.memberships(null, catalog), "memberships");
  const iliasFeed = ok(await client.calendarFeedUrl(), "ILIAS feed link");
  const almaFeed = ok(await alma.timetableFeedUrl(), "Alma feed link");
  const readAlma = async () => {
    const read = almaTimetable((await almaSession.fetchPage({ url: almaFeed })).body, { until });
    if (read.kind !== "timetable") throw new Error(`Demo university: Alma feed (${read.kind})`);
    return read.timetable;
  };
  const almaBefore = await readAlma();
  transport.publishNewVersions();
  const almaNow = await readAlma();
  const calendar = iliasCalendar((await iliasSession.fetchPage({ url: iliasFeed })).body, { until });
  if (calendar.kind !== "calendar") throw new Error(`Demo university: ILIAS feed (${calendar.kind})`);

  const modules = new Map<string, ModuleCode>();
  const visit = async (
    target: { refId: string; type: string; url?: string | null },
    code: ModuleCode,
  ): Promise<void> => {
    const listing = await client.container(target);
    if (listing.kind !== "ok") return;
    for (const item of listing.value.items) {
      if (item.refId !== null) modules.set(item.refId, code);
      if (descends(item)) await visit({ refId: item.refId ?? "", type: item.type, url: item.url }, code);
    }
  };
  for (const course of memberships.courses) {
    if (course.moduleCode === null) continue;
    modules.set(course.refId, course.moduleCode);
    await visit({ refId: course.refId, type: course.type }, course.moduleCode);
  }
  return { memberships, calendar, almaBefore, alma: almaNow, modules };
}
