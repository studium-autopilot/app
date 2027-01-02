import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useReducer, useState } from "react";
import { Keyboard, Linking, Platform, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { desktopScreens } from "../../../native/desktopPlatform";
import { eduVpnLink } from "../../../runtime/eduVpn";
import { useSnapshotSelector } from "../../../state/store";
import { useNow } from "../../model/useNow";
import { useFolderPick } from "../FolderStep";
import { welcomeOffersJoin } from "../joinText";
import type { Start as Started } from "../../../runtime/arrival";
import { useReduceMotion } from "../../../ui";
import type { From } from "./ground/scene";
import { useScene } from "./ground/useScene";
import { useSluggish } from "./ground/useSluggish";
import { BEGIN, flowAfter, stepOf, type Page } from "./model/flow";
import { questionsOf } from "./model/questions";
import { useReach, type Enrolled } from "./model/reading";
import { startOf, type FirstStart } from "./model/useFirstStart";
import { useLists } from "./model/useLists";
import { useOwn } from "./model/useOwn";
import { FolderPage } from "./pages/FolderPage";
import { asideOf, keyOf } from "./pages/keys";
import { KnownPage } from "./pages/KnownPage";
import { Opening } from "./pages/Opening";
import { SearchHead } from "./pages/SearchHead";
import { SignIn } from "./pages/SignIn";
import { Waiting, type Words } from "./pages/Waiting";
import { Which } from "./pages/Which";
import { DegreeBar } from "./parts/DegreeBar";
import { Key } from "./parts/Key";
import { barPlace, headTop, overBar } from "./parts/place";
import { Linger, Show } from "./parts/Show";
import { TopBar } from "./parts/TopBar";
import { useFrame } from "./parts/useFrame";
import { useKeyboardLift } from "./parts/useKeyboardLift";

/** Where the opening's words end before they have been measured. */
const WORDS = 140;
/** Where the words over the week end before they have been measured. */
const KNOWN = 190;
/** The degrees come once the keys have come together, in ms. */
const TABS = 420;
const NOT_IN_ALMA = "Angemeldet. In Alma stand dein Studiengang nicht eindeutig.";

interface StartProps {
  start: FirstStart;
  /** The student is set up: Heute comes, and greets them by this name. */
  arrival: Started | null;
  /** Heute stands there, and nothing of this is left over it. */
  onLanded: () => void;
}

/**
 * The first start: the semester lies before the student, they sign in, and the university's answer makes it their own. The words
 * and the button are there with the page; what lies behind them comes when it can (`useScene`).
 */
export function Start({ start, arrival, onLanded }: StartProps) {
  const sluggish = useSluggish();
  const still = useReduceMotion() || sluggish;
  const frame = useFrame();
  const [flow, tell] = useReducer(flowAfter, BEGIN);
  const { page, trail, semester, told, named } = flow;
  const step = stepOf(page);
  const { login, said } = start;
  const { today } = useNow();
  const signing = page === "login";
  const folder = useFolderPick();
  const placed = folder === null || folder.state?.kind === "ready";
  useEffect(() => {
    if (page === "folder" && placed) tell({ kind: "go", to: "login" });
  }, [page, placed]);
  const { reach, again, leavesForVpn } = useReach(signing);
  const [anyway, setAnyway] = useState(false);
  const away = signing && !anyway && (reach === "outside" || reach === "offline");
  /** From "Verbinden" until the university has said what the student studies. */
  const reading = signing && (login.connect.busy || said.kind !== "nothing");
  const relay = useSnapshotSelector((st) => st.settings.relay);
  const joins = welcomeOffersJoin(desktopScreens(), relay);
  const lift = useKeyboardLift();
  const spoken = useSharedValue(headTop(frame) + WORDS);
  const onFoot = useCallback((y: number) => void (spoken.value = withTiming(y, { duration: 500 })), [spoken]);
  const go = (to: Page) => {
    Keyboard.dismiss();
    tell({ kind: "go", to });
  };
  const lists = useLists({ page, degree: start.degree });
  const [from, setFrom] = useState<From | null>(null);
  const [foot, setFoot] = useState(headTop(frame) + KNOWN);
  const choose = (key: string, flown: From | null) => {
    const picked = lists.listing.picks.get(key);
    if (!picked) return;
    if (picked.kind === "missing") return go("missing");
    setFrom(flown);
    if (picked.kind === "named") {
      start.nameMissing(picked.name);
      return tell({ kind: "picked", title: picked.name, parts: false });
    }
    if (picked.kind === "part") {
      start.pickPart(picked.family, semester);
      return tell({ kind: "parted", title: picked.title });
    }
    const parts = start.pickProgramme(picked.family, semester);
    tell({ kind: "picked", title: picked.title, parts });
  };
  const list = {
    ...{ on: step === "programme", page: lists.key, onChoose: choose },
    ...{ items: lists.listing.items, note: lists.listing.note },
  };
  const track = start.track ?? start.settled;
  const own = useOwn({ semester: step === "semester" || step === "week" ? semester : null, first: flow.first, track });
  const say = (n: number) => {
    if (n < 1 || n === semester) return;
    if (!named) start.followSemester(semester, n);
    tell({ kind: "semester", semester: n });
  };
  const scene = useScene({
    ...{ arriving: arrival !== null, name: arrival?.name ?? "", onLanded },
    ...{ frame, still, asking: step !== "week", step, reading, away, lift, spoken, list, own, foot },
    signed: said.kind !== "nothing",
    onStep: (by) => semester !== null && say(semester + by),
  });

  const confirm = (one: Enrolled) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setFrom(null);
    start.enrol(one);
    tell({ kind: "told", title: one.name, semester: one.semester });
  };
  /** Alma has more than one programme, and only the student knows which of them the app is for. */
  const between = signing && said.kind === "read" && said.certain && said.enrolled.length > 1;
  // The university's answer, once: what it is sure of is the student's programme, and everything else is theirs to say.
  useEffect(() => {
    if (said.kind !== "read" || !signing) return;
    const [one, two] = said.enrolled;
    if (!said.certain || !one) tell({ kind: "unsure" });
    else if (!two) confirm(one);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [said, page]);

  const { questions, open } = questionsOf(start, own, named);
  const confirmed = () => {
    if (semester === null) return;
    Keyboard.dismiss();
    tell({ kind: "finished" });
    start.finish(semester);
  };
  const button = keyOf({
    ...{ page, away, told, login, folder, onGo: go, onConfirmed: confirmed },
    answered: semester !== null && !open,
    signIn: placed ? "login" : "folder",
  });
  const waiting: Words | null =
    !reading || between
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
    <GestureHandlerRootView style={styles.fill}>
      <Linger.Provider value={arrival !== null}>
        {/* What flies out of the picture makes no page to scroll. */}
        <View style={styles.picture} pointerEvents="none">
          {scene.view}
        </View>
        {scene.hand}
        <Opening on={step === "start"} still={still} frame={frame} travelled={scene.travelled} onFoot={onFoot} />
        <FolderPage on={page === "folder"} still={still} frame={frame} folder={folder} onFoot={onFoot} />
        <SignIn
          on={signing && !reading}
          sent={login.connect.busy || said.kind !== "nothing"}
          still={still}
          frame={frame}
          lift={lift}
          login={login}
          reach={anyway ? "open" : reach}
          onAnyway={() => setAnyway(true)}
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
          note={page === "programme" && said.kind === "read" && !told ? NOT_IN_ALMA : null}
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
        <Which on={between} still={still} frame={frame} between={between ? said.enrolled : []} onPick={confirm} />
        <KnownPage
          on={step === "semester"}
          early={step === "programme" || reading}
          still={still}
          frame={frame}
          title={flow.title}
          from={from}
          told={told}
          semester={semester}
          since={semester === null ? null : startOf(today, semester)}
          po={named ? start.po : null}
          questions={questions}
          onSemester={say}
          onTitle={() => go("programme")}
          onFoot={setFoot}
        />
        <Waiting said={waiting ?? scene.said} still={still} frame={frame} onFoot={onFoot} />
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
            reading
              ? null
              : asideOf({ page, away, joins, onGo: go, onAgain: again, onJoin: () => router.push("/verbinden") })
          }
        />
      </Linger.Provider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  picture: { ...StyleSheet.absoluteFill, overflow: "hidden" },
  bar: { position: "absolute" },
});
