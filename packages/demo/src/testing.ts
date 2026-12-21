/** Test support, imported only by tests: the demo transport behind the real uni sessions, login and clients. Not exported. */
import { berlinToday, type Clock } from "@studium-autopilot/core";
import {
  INITIAL_LOGIN_STATE,
  almaPasswordLogin,
  attemptLogin,
  createAlma,
  createIliasClient,
  createRunQueue,
  createSession,
  shibbolethPasswordLogin,
  verifyCredentials,
  type ContainerItem,
  type Credentials,
  type LoginState,
  type LoginStateStore,
  type Session,
  type Throttle,
} from "@studium-autopilot/uni";
import { createDemoTransport, type DemoTransport } from "./transport";

/** Monday 9 November 2026, 10:00 in Berlin. */
export const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };
const noThrottle: Throttle = { acquire: async () => () => undefined };

export function demoSetup(
  clock: Clock = MONDAY,
  username = "demo",
  transport: DemoTransport = createDemoTransport({ clock }),
) {
  let state: LoginState = INITIAL_LOGIN_STATE;
  const store: LoginStateStore = { load: async () => state, save: async (next) => void (state = next) };
  const credentials: Credentials = { username, readPassword: async () => "irgendein Passwort" };
  const session = (service: "ilias" | "alma"): Session =>
    createSession({ service, transport, throttle: noThrottle, userAgent: "test" });
  const ilias = session("ilias");
  const login = shibbolethPasswordLogin(credentials);
  const client = createIliasClient({
    session: ilias,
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
  const verify = () => verifyCredentials({ login, session: ilias, store, clock });
  return { transport, client, alma, ilias, almaSession, verify, state: () => state };
}

const descends = (item: ContainerItem) =>
  (item.kind === "folder" || item.kind === "session") &&
  item.member !== false &&
  item.refId !== null &&
  item.url !== null;

/** Walks every container the document sync would: memberships, then folders, sessions, groups and content pages. */
export async function crawl(setup: ReturnType<typeof demoSetup>) {
  const memberships = await setup.client.memberships();
  if (memberships.kind !== "ok") throw new Error(`memberships: ${memberships.kind}`);
  const files: { item: ContainerItem; path: string[] }[] = [];
  const containers: { path: string[]; kind: string }[] = [];
  const visit = async (target: { refId: string; type: string; url?: string | null }, path: string[]) => {
    const listing = await setup.client.container(target);
    containers.push({ path, kind: listing.kind });
    if (listing.kind !== "ok") return;
    for (const item of listing.value.items) {
      if (item.kind === "file") files.push({ item, path });
      else if (descends(item))
        await visit({ refId: item.refId ?? "", type: item.type, url: item.url }, [...path, item.title]);
    }
  };
  for (const one of [...memberships.value.courses, ...memberships.value.groups])
    await visit({ refId: one.refId, type: one.type }, [one.title]);
  return { memberships: memberships.value, files, containers };
}
