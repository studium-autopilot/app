/**
 * Helpers over the store's working state (`Runtime`, contracts in `runtimeTypes.ts`): device-value persistence, mode-switched
 * university transports/throttles/probes, and Mensa/university sessions.
 */
import { createDemoTransport } from "@studium-autopilot/demo";
import {
  createHostContact,
  createSession,
  createTimeoutProbe,
  userAgent,
  type FeedRenewalStore,
  type HostContact,
  type LoginStateStore,
  type Session,
  type Sleep,
  type TimeoutProbe,
  type Transport,
  type Lane,
  type Trigger,
} from "@studium-autopilot/uni";
import { saveDeviceValue, saveDeviceValues, type DeviceValues } from "../data/deviceRepo";
import { createThrottles, createUniAccess, type Throttles, type UniAccess } from "./uniAccess";
import type { Runtime } from "./runtimeTypes";

export type {
  AppStoreDeps,
  ConnectorRuntime,
  DocumentsRuntime,
  LoginStatus,
  MensaRuntime,
  MirrorRuntime,
  RefreshStatus,
  Runtime,
  SyncRuntime,
  UniRuntime,
} from "./runtimeTypes";

export const sleepFor = (rt: Runtime): Sleep =>
  rt.deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));

export async function setDevice<K extends keyof DeviceValues>(
  rt: Runtime,
  key: K,
  value: DeviceValues[K],
): Promise<void> {
  rt.device = { ...rt.device, [key]: value };
  await saveDeviceValue(rt.db, key, value);
}

/** Several values in one transaction: a kill keeps all of them or none. */
export async function setDevices(rt: Runtime, values: Partial<DeviceValues>): Promise<void> {
  rt.device = { ...rt.device, ...values };
  await rt.db.transaction((tx) => saveDeviceValues(tx, values));
}

/** The transport of the current mode; the demo transport is made once per demo session. */
function transportOf(rt: Runtime): Transport {
  if (!rt.device.demo) return rt.deps.transport;
  if (!rt.uni.demoTransport) {
    rt.uni.demoTransport = createDemoTransport({
      clock: rt.deps.clock,
      writeFile: (destination, bytes) => rt.deps.files.writeBytes(destination, bytes),
      // A fresh demo shows the first version, then publishes the second ("neue Fassung · S. 2–3"); later launches start at 2.
      documentRevision: rt.device.demoPublished ? 2 : 1,
      // The demo student synced once on campus: the network changes after the first sync published the second version.
      network: () => (rt.device.demoPublished ? (rt.deps.demoNetwork ?? "open") : "open"),
      // Off campus, a host the app gives a short first answer keeps it waiting that long, as the device's would.
      wait: sleepFor(rt),
      ...(rt.deps.demoVariant ? { variant: rt.deps.demoVariant } : {}),
      ...(rt.deps.demoScenarios?.mensa ? { mensa: rt.deps.demoScenarios.mensa } : {}),
    });
  }
  return rt.uni.demoTransport;
}

function throttlesOf(rt: Runtime): Throttles {
  rt.uni.throttles ??= createThrottles(rt.deps.clock, sleepFor(rt), rt.device.demo);
  return rt.uni.throttles;
}

/** Runs a login apart from every other of the app's (`Throttles.logins`), so a rejected password is never sent twice. */
export const inLoginTurn = <T>(rt: Runtime, login: () => Promise<T>): Promise<T> => throttlesOf(rt).logins(login);

/** Switching between demo and live mode: the next work gets the other transport, throttles, probe and hosts' answers. */
export function resetTransport(rt: Runtime): void {
  rt.uni.demoTransport = null;
  rt.uni.throttles = null;
  rt.uni.timeoutProbe = null;
  rt.uni.hostContact = null;
  rt.uni.degrees = null;
}

/** When each host last answered (`createHostContact`), shared by the sessions of every piece of work. */
function contactOf(rt: Runtime): HostContact {
  rt.uni.hostContact ??= createHostContact({ clock: rt.deps.clock });
  return rt.uni.hostContact;
}

/** The probe of the university's website (`createTimeoutProbe`) over the current mode's transport. */
function probeOf(rt: Runtime): TimeoutProbe {
  rt.uni.timeoutProbe ??= createTimeoutProbe({
    session: createSession({
      service: "uni-web",
      transport: transportOf(rt),
      throttle: throttlesOf(rt).uniWeb,
      userAgent: userAgent(rt.deps.appVersion),
    }),
    clock: rt.deps.clock,
  });
  return rt.uni.timeoutProbe;
}

export const loginStoreOf = (rt: Runtime): LoginStateStore => ({
  load: async () => rt.device.loginState,
  save: (state) => setDevice(rt, "loginState", state),
});

const renewalStoreOf = (rt: Runtime): FeedRenewalStore => ({
  lastRenewal: async (feed) => rt.device.feedRenewal[feed] ?? null,
  setLastRenewal: (feed, at) => setDevice(rt, "feedRenewal", { ...rt.device.feedRenewal, [feed]: at }),
});

/** The Studierendenwerk's meal plans: public, no login; the demo's invented canteens in demo mode. */
export function mensaSession(rt: Runtime): Session {
  return createSession({
    service: "mensa",
    transport: transportOf(rt),
    throttle: throttlesOf(rt).mensa,
    userAgent: userAgent(rt.deps.appVersion),
    contact: contactOf(rt),
  });
}

/** ILIAS for the one question whether it answers: without the probe, so a timeout asks no second host. */
export function iliasReachSession(rt: Runtime): Session {
  return createSession({
    service: "ilias",
    transport: transportOf(rt),
    throttle: throttlesOf(rt).ilias,
    userAgent: userAgent(rt.deps.appVersion),
    contact: contactOf(rt),
  });
}

/** University access for one piece of work; null without a stored login. */
export function accessOf(
  rt: Runtime,
  trigger: Trigger,
  override?: { userName: string; password: string },
  lane?: Lane,
): UniAccess | null {
  const userName = override?.userName ?? rt.uni.login.userName;
  if (!userName || (!override && !rt.uni.login.stored)) return null;
  return createUniAccess({
    transport: transportOf(rt),
    throttles: throttlesOf(rt),
    clock: rt.deps.clock,
    userAgent: userAgent(rt.deps.appVersion),
    userName,
    readPassword: override ? async () => override.password : () => rt.credentials.password(userName),
    loginStore: loginStoreOf(rt),
    renewalStore: renewalStoreOf(rt),
    trigger,
    ...(lane ? { lane } : {}),
    probe: probeOf(rt),
    contact: contactOf(rt),
  });
}
