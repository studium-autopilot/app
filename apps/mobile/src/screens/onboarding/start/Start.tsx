import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useReducer } from "react";
import { Keyboard, Linking, Platform, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { desktopScreens } from "../../../native/desktopPlatform";
import { eduVpnLink } from "../../../runtime/eduVpn";
import { useReduceMotion, useTheme } from "../../../ui";
import { useScene } from "./ground/useScene";
import { BEGIN, flowAfter, stepOf, type Page } from "./model/flow";
import { useReach } from "./model/reading";
import type { FirstStart } from "./model/useFirstStart";
import { useLists } from "./model/useLists";
import { Opening } from "./pages/Opening";
import { SearchHead } from "./pages/SearchHead";
import { SignIn } from "./pages/SignIn";
import { Waiting, type Words } from "./pages/Waiting";
import { DegreeBar } from "./parts/DegreeBar";
import { Key, type KeyProps } from "./parts/Key";
import { barPlace, headTop, overBar } from "./parts/place";
import { Show } from "./parts/Show";
import { TopBar } from "./parts/TopBar";
import { useFrame } from "./parts/useFrame";
import { useKeyboardLift } from "./parts/useKeyboardLift";

/** Where the opening's words end before they have been measured. */
const WORDS = 140;
/** The degrees come once the keys have come together, in ms. */
const TABS = 420;
const NOT_IN_ALMA = "Angemeldet. In Alma stand dein Studiengang nicht eindeutig.";

/**
 * The first start: the semester lies before the student, they sign in, and the university's answer makes it their own. The words
 * and the button are there with the page; what lies behind them comes when it can (`useScene`).
 */
export function Start({ start }: { start: FirstStart }) {
  const { colors } = useTheme();
  const still = useReduceMotion();
  const frame = useFrame();
  const [flow, tell] = useReducer(flowAfter, BEGIN);
  const { page, trail } = flow;
  const step = stepOf(page);
  const { login, said } = start;
  const { reach, again, leavesForVpn } = useReach(step === "login");
  const away = reach === "outside" || reach === "offline";
  /** From "Verbinden" until the university has said what the student studies. */
  const reading = step === "login" && (login.connect.busy || said.kind !== "nothing");
  const lift = useKeyboardLift();
  const spoken = useSharedValue(headTop(frame) + WORDS);
  const onFoot = useCallback((y: number) => void (spoken.value = withTiming(y, { duration: 500 })), [spoken]);
  const go = (to: Page) => {
    Keyboard.dismiss();
    tell({ kind: "go", to });
  };
  const lists = useLists({ page, degree: start.degree });
  const choose = (key: string) => {
    const picked = lists.listing.picks.get(key);
    if (!picked) return;
    if (picked.kind === "missing") return go("missing");
    if (picked.kind === "named") {
      start.nameMissing(picked.name);
      return tell({ kind: "picked", title: picked.name, parts: false });
    }
    if (picked.kind === "part") {
      start.pickPart(picked.family, flow.semester);
      return tell({ kind: "parted", title: picked.title });
    }
    const parts = start.pickProgramme(picked.family, flow.semester);
    tell({ kind: "picked", title: picked.title, parts });
  };
  const list = {
    ...{ on: step === "programme", page: lists.key, onChoose: choose },
    ...{ items: lists.listing.items, note: lists.listing.note },
  };
  const scene = useScene({ frame, still, asking: true, step, reading, away, lift, spoken, list });

  // The university's answer, once: what it is sure of is the student's programme, and everything else is theirs to say.
  useEffect(() => {
    if (said.kind !== "read" || step !== "login") return;
    const [one, two] = said.enrolled;
    if (!said.certain || !one || two) return tell({ kind: "unsure" });
    start.enrol(one);
    tell({ kind: "told", title: one.name, semester: one.semester });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [said, page]);

  const button: KeyProps | null =
    step === "start"
      ? { label: "Mit der Uni verbinden", onPress: () => go("login") }
      : step !== "login"
        ? null
        : away
          ? { label: "Studiengang selbst wählen", onPress: () => go("programme") }
          : {
              label: "Verbinden",
              disabled: login.connect.disabled,
              onPress: () => {
                Keyboard.dismiss();
                login.connect.onPress();
              },
            };
  const waiting: Words | null = !reading
    ? null
    : said.kind === "nothing"
      ? { title: "Anmelden …", text: null }
      : { title: "Angemeldet.", text: "Die App sucht deinen Studiengang in Alma." };
  const bar = barPlace(frame);
  const riding = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.max(0, lift.value - bar.bottom + 14) }],
  }));
  const vpn = eduVpnLink(desktopScreens(), Platform.OS);
  return (
    <GestureHandlerRootView style={[styles.fill, { backgroundColor: colors.bg }]}>
      {scene.view}
      {scene.hand}
      <Opening on={step === "start"} still={still} frame={frame} travelled={scene.travelled} onFoot={onFoot} />
      <SignIn
        on={step === "login" && !reading}
        sent={login.connect.busy || said.kind !== "nothing"}
        still={still}
        frame={frame}
        lift={lift}
        login={login}
        reach={reach}
        onVpn={() => {
          leavesForVpn();
          void Linking.openURL(vpn.url);
        }}
        onFoot={onFoot}
      />
      {scene.rows}
      <SearchHead
        {...lists.head}
        on={step === "programme"}
        early={step === "login"}
        still={still}
        frame={frame}
        note={page === "programme" && said.kind === "read" && !flow.told ? NOT_IN_ALMA : null}
        query={lists.query}
        onQuery={lists.setQuery}
      />
      <Show
        on={step === "programme" && lists.tabbed}
        early={step === "login"}
        still={still}
        after={still ? 0 : TABS}
        style={[styles.bar, { left: bar.left, width: bar.width, bottom: bar.bottom - 5 }]}
      >
        <DegreeBar
          labels={lists.tabs}
          at={lists.tab}
          onChange={(next) => {
            Keyboard.dismiss();
            void Haptics.selectionAsync();
            lists.setTab(next);
          }}
        />
      </Show>
      <Waiting said={waiting} still={still} frame={frame} onFoot={onFoot} />
      <Animated.View
        style={[styles.bar, { left: bar.left, width: bar.width, bottom: bar.bottom - 5 }, riding]}
        pointerEvents="box-none"
      >
        <Show on={button !== null && !reading} atOnce={step === "start"} still={still}>
          {button ? <Key {...button} /> : <View style={{ height: overBar(frame) - bar.bottom }} />}
        </Show>
      </Animated.View>
      <TopBar
        frame={frame}
        still={still}
        onBack={
          trail.length === 0 || reading
            ? null
            : () => {
                Keyboard.dismiss();
                void Haptics.selectionAsync();
                tell({ kind: "back" });
              }
        }
        other={
          step !== "login" || reading
            ? null
            : away
              ? { label: "Nochmal prüfen", onPress: again }
              : { label: "Später", hint: "Du wählst deinen Studiengang selbst.", onPress: () => go("programme") }
        }
      />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 }, bar: { position: "absolute" } });
