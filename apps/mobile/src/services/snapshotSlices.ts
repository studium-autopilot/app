import type { LoginState } from "@studium-autopilot/uni";
import type {
  ChangeNotifications,
  CentralStatus,
  DocumentStorage,
  ProgrammeRequest,
  SyncValues,
} from "../data/deviceRepo";
import type { ConnectionsSnapshot } from "../state/connections";
import type { RelayStatus } from "../state/relay";
import type { DatesView, DeviceSettings, ModulePart, SyncStatus } from "../state/store";
import type { LoginStatus, RefreshStatus } from "./runtime";

export const pausedUntilOf = (state: LoginState): number =>
  Math.max(0, ...Object.values(state.services).map((s) => s.pausedUntil ?? 0));

/** `paused`: the pause runs now, passed in so the memo of the connections ends with it. */
export function uniLoginOf(login: LoginStatus, state: LoginState, paused: boolean): ConnectionsSnapshot["uniLogin"] {
  const userName = login.userName;
  const pausedUntil = pausedUntilOf(state);
  const stored = userName !== null && login.stored;
  const interactive = Object.values(state.services).find((s) => s.interactive !== null)?.interactive ?? null;
  const of = (value: ConnectionsSnapshot["uniLogin"]["state"]) => ({
    state: value,
    stored,
    userName,
    pausedUntil: value === "paused" ? pausedUntil : null,
    interactive: value === "interactive" ? interactive : null,
  });
  if (login.checking) return of("checking");
  if (!stored) return { state: "none", stored, userName: null, pausedUntil: null, interactive: null };
  if (state.rejectedAt !== null) return of("rejected");
  if (interactive !== null) return of("interactive");
  if (paused) return of("paused");
  // Credentials are stored only after ILIAS accepted them.
  return of("verified");
}

export const centralStatusOf = (status: CentralStatus): ConnectionsSnapshot["central"] => ({
  state: status.state,
  checkedAt: status.checkedAt,
  notice: status.notice,
});

export const connectionsOf = (
  login: ConnectionsSnapshot["uniLogin"],
  refresh: RefreshStatus,
  centralStatus: ConnectionsSnapshot["central"],
  notifications: ConnectionsSnapshot["notifications"],
  refreshRuns: ConnectionsSnapshot["refreshRuns"],
): ConnectionsSnapshot => ({
  uniLogin: login,
  refresh,
  central: centralStatus,
  notifications,
  refreshRuns,
});

export const syncStatusOf = (values: SyncValues, supported: boolean, running: boolean): SyncStatus => ({
  supported,
  on: values.on,
  running,
  lastSyncAt: values.lastSyncAt,
  problem: values.problem,
});

export const relayStatusOf = (
  values: SyncValues,
  supported: boolean,
  running: boolean,
  canCreate: boolean,
): RelayStatus => ({
  ...syncStatusOf(values, supported, running),
  devices: values.devices,
  open: values.open ?? null,
  canCreate,
});

export const deviceSettingsOf = (
  appearance: DeviceSettings["appearance"],
  colourSet: DeviceSettings["colourSet"],
  storage: DocumentStorage,
  changes: ChangeNotifications,
  sidebarModules: boolean,
  sidebar: DeviceSettings["sidebar"],
  barVersion: DeviceSettings["barVersion"],
  todayLook: DeviceSettings["todayLook"],
  modulePart: ModulePart,
  datesView: DatesView,
  loginCardPutAway: boolean,
  programmeRequest: ProgrammeRequest | null,
  sync: SyncStatus,
  relay: RelayStatus,
): DeviceSettings => ({
  appearance,
  colourSet,
  documentStorage: {
    chosen: storage.chosen,
    active: storage.active,
    moving: storage.moving,
    problem: storage.problem,
  },
  changeNotifications: changes,
  sidebarModules,
  sidebar,
  barVersion,
  todayLook,
  modulePart,
  datesView,
  loginCardPutAway,
  programmeRequest: programmeRequest
    ? {
        programme: programmeRequest.programme,
        sent: programmeRequest.sentAt !== null,
        ...(programmeRequest.sentAt === null && programmeRequest.refused ? { refused: true as const } : {}),
      }
    : null,
  sync,
  relay,
});
