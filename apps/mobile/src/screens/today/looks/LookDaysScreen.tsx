import { useEffect, useMemo, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BAR_VERSION } from "../../../runtime/bars";
import { goBack, holdLinks } from "../../../runtime/navigation";
import { TODAY_LOOK, TODAY_LOOKS, type TodayLook } from "../../../runtime/todayLooks";
import type { AppStoreHandle } from "../../../state/appStore";
import { LOOK_DAYS, openLookDay, type LookDay } from "../../../state/lookDays";
import { StoreProvider, useSnapshotSelector } from "../../../state/store";
import {
  Button,
  ColourSetProvider,
  PageFrameProvider,
  Segmented,
  shortDate,
  SPACE,
  StatusBand,
  time,
  Txt,
  useLayout,
  useTheme,
  type PageFrame,
} from "../../../ui";
import { navForm } from "../../shell/navForm";
import { NavShellProvider } from "../../shell/navShell";
import { TodayScreen } from "../TodayScreen";

/**
 * Only on the branch trial/heute: Heute's designs on eight days with invented data, over a store per day that ends with it
 * (`lookDays.ts`). ‹ › lead to the next day, the design changes on the spot, and links out of the page lead nowhere.
 */
export function LookDaysScreen() {
  const chosen = useSnapshotSelector((s) => s.settings.todayLook) ?? TODAY_LOOK;
  const colourSet = useSnapshotSelector((s) => s.settings.colourSet);
  const version = useSnapshotSelector((s) => s.settings.barVersion) ?? BAR_VERSION;
  const [look, setLook] = useState<TodayLook>(chosen);
  const [at, setAt] = useState(0);
  const [panel, setPanel] = useState(0);
  const { colors } = useTheme();
  const { width } = useLayout();
  const insets = useSafeAreaInsets();
  // The page's head has the buttons of the chosen tabs, though no tabs show here.
  const form = navForm(useWindowDimensions(), null);
  const shell = useMemo(() => ({ form, version, other: false, tops: {} }), [form, version]);
  useEffect(holdLinks, []);
  const frame = useMemo<PageFrame>(
    () => ({ width, insets, window: insets, clear: Math.max(0, panel - insets.bottom) }),
    [width, insets, panel],
  );
  const day = LOOK_DAYS[at] as LookDay;
  const step = (by: number) => setAt((at + by + LOOK_DAYS.length) % LOOK_DAYS.length);
  return (
    <ColourSetProvider value={colourSet}>
      <View style={[styles.fill, { backgroundColor: colors.bg }]}>
        <PageFrameProvider frame={frame}>
          <NavShellProvider value={shell}>
            <DayPage key={at} day={day} look={look} />
          </NavShellProvider>
          <StatusBand covered={false} />
        </PageFrameProvider>
        <View
          onLayout={(e) => setPanel(e.nativeEvent.layout.height)}
          style={[
            styles.panel,
            { paddingBottom: insets.bottom + SPACE.s, backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.line}>
            <Button label="Zurück" variant="quiet" small onPress={() => goBack()} />
            <View style={styles.name}>
              <Txt variant="meta" weight="semibold" center>
                {day.title}
              </Txt>
              <Txt variant="small" tone="muted" center tabular>
                {`${shortDate(day.date, day.date)}, ${time(day.minute)}, Tag ${at + 1} von ${LOOK_DAYS.length}`}
              </Txt>
            </View>
            <Button label="Nächster Tag" variant="quiet" small onPress={() => step(1)} />
          </View>
          <Segmented options={TODAY_LOOKS} value={look} onChange={setLook} />
        </View>
      </View>
    </ColourSetProvider>
  );
}

/** Filling a day holds the thread for a second or two, so it waits until the page has slid in. */
const SLID_IN = 400;

function DayPage({ day, look }: { day: LookDay; look: TodayLook }) {
  const [store, setStore] = useState<AppStoreHandle | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => {
    let open = true;
    let close: () => void = () => undefined;
    const start = setTimeout(() => {
      const { store: own, ready } = openLookDay(day);
      setStore(own);
      ready.then(
        () => open && setState("ready"),
        () => open && setState("failed"),
      );
      // A store still filling is closed once it is done.
      close = () => void ready.catch(() => undefined).then(() => own.close());
    }, SLID_IN);
    return () => {
      open = false;
      clearTimeout(start);
      close();
    };
  }, [day]);
  useEffect(() => void store?.ready.then(() => store.actions.settings.setTodayLook(look)), [store, look]);
  if (state !== "ready" || !store)
    return (
      <View style={styles.wait}>
        <Txt tone="muted" center>
          {state === "loading" ? "Der Beispieltag wird geladen …" : "Der Beispieltag ließ sich nicht laden."}
        </Txt>
      </View>
    );
  return (
    <StoreProvider value={store}>
      <TodayScreen />
    </StoreProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  wait: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACE.l },
  panel: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    gap: SPACE.s,
    paddingTop: SPACE.s,
    paddingHorizontal: SPACE.m,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  name: { flex: 1, minWidth: 0 },
});
