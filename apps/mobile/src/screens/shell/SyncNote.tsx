import type { SFSymbol } from "expo-symbols";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { desktopScreens } from "../../native/desktopPlatform";
import { folderChoice } from "../../native/folderChoice";
import type { ConnectionsSnapshot } from "../../state/connections";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { refreshDoneText, refreshProblemText, refreshRunningText } from "../../runtime/refreshLabels";
import { noteAfter, SYNC_NOTE_MS, withFolderLost, type SyncNote } from "../../runtime/syncNote";
import {
  FLOAT_HEIGHT,
  Icon,
  ICON,
  RADIUS,
  sheetFloat,
  SPACE,
  type TextTone,
  Txt,
  useLayout,
  useReduceMotion,
  useTheme,
} from "../../ui";
import { FOLDER_LOST_NOTE } from "../onboarding/folderText";
import { capsule } from "./capsule";
import { floatShadow, floatSurface } from "./floatLook";
import type { NavForm } from "./navForm";
import { RefreshButton } from "./RefreshButton";

/** At most this wide on an iPad: a line of status, not a bar across the screen. */
const NOTE_MAX = 340;
const BAR = 3;
/** The open bar's moving part, as a share of the track. */
const SWEEP = 0.3;
/** How long the filled bar takes to its next share: smooth steps, not jumps, still quick enough to keep up. */
const FILL_MS = 300;

/**
 * Whether the student's folder (Android, `folderChoice`; never elsewhere) lost its grant: read as a refresh starts and as it
 * ends, so the ending names the folder (`withFolderLost`) from its first frame.
 */
function useFolderLost(running: boolean): boolean {
  const [lost, setLost] = useState(false);
  useEffect(() => {
    let live = true;
    void folderChoice?.state().then(
      (state) => live && setLost(state.kind === "lost"),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [running]);
  return lost;
}

/**
 * The note to show now: loading as the refresh goes, an ending for its time (`noteAfter`, `SYNC_NOTE_MS`), the folder's when it
 * is lost (`withFolderLost`). An ending is said to VoiceOver where `announce`: once, by the pages' note, which stays drawn under
 * every sheet.
 */
function useSyncNote(refresh: ConnectionsSnapshot["refresh"], announce: boolean): SyncNote | null {
  const folderLost = useFolderLost(refresh.running);
  const [note, setNote] = useState<SyncNote | null>(null);
  const was = useRef<ConnectionsSnapshot["refresh"] | null>(null);
  useEffect(() => {
    // Read now: the updater runs later, after `was` moved on.
    const before = was.current;
    was.current = refresh;
    setNote((shown) => noteAfter(before, refresh, shown));
  }, [refresh]);
  const told = useMemo(() => withFolderLost(note, folderLost), [note, folderLost]);
  const ending = told && told.kind !== "loading" ? told : null;
  useEffect(() => {
    if (!ending) return;
    // Every ending, a failure too: the note is the refresh's only sign (the pull's spinner only answers the finger).
    if (announce) AccessibilityInfo.announceForAccessibility(noteText(ending, null));
    const id = setTimeout(() => setNote((shown) => (shown === note ? null : shown)), SYNC_NOTE_MS[ending.kind]);
    return () => clearTimeout(id);
  }, [ending, note, announce]);
  return told;
}

function noteText(note: SyncNote, interactive: "consent" | "mfa" | null): string {
  if (note.kind === "loading") return refreshRunningText(note.files);
  if (note.kind === "done") return refreshDoneText(note.downloaded);
  if (note.folderLost) return FOLDER_LOST_NOTE;
  return note.problem ? refreshProblemText(note.problem, note.closed, interactive) : "Aktualisieren fehlgeschlagen";
}

const MARK: Readonly<Record<"done" | "partial" | "failed", { symbol: SFSymbol; tone: TextTone }>> = {
  done: { symbol: "checkmark", tone: "good" },
  partial: { symbol: "exclamationmark.triangle", tone: "warn" },
  failed: { symbol: "xmark", tone: "bad" },
};

/** Where the note stands: over the pages, in the wide sidebar's foot, or over a Windows sheet. */
export type NotePlace =
  | { kind: "pages"; form: Exclude<NavForm, "wide">; clear: number; safeBottom: number }
  | { kind: "foot" }
  | { kind: "sheet" };

/** Over the bar its last row's room (16 pt) holds part of the note, which stands 8 pt off the bar. */
const OFF_BAR = SPACE.l - SPACE.s;

function noteAt(place: NotePlace, room: { edge: number; width: number; bottom: number }): ViewStyle {
  const { edge, width, bottom } = room;
  if (place.kind === "foot") return { marginHorizontal: SPACE.xs, marginBottom: SPACE.s, borderRadius: RADIUS.card };
  const float = { position: "absolute", width: Math.min(NOTE_MAX, width - 2 * edge) } as const;
  if (place.kind === "sheet") return { ...float, right: edge, bottom: sheetFloat(bottom, edge).bottom };
  if (place.form === "bar") return { ...float, right: edge, bottom: place.clear - OFF_BAR };
  return { ...float, left: edge, bottom: Math.max(edge, place.safeBottom) };
}

/**
 * The sync note (`syncNote.ts`): right over a phone's bar, at the page's foot beside a narrow sidebar, in a wide one's own foot.
 * A card's surface lifted by a soft shadow, the text in `meta`, and while loading a 3 pt bar under it, filled by how far the
 * refresh is or sweeping while nothing answered yet. Fades in and out (with a short rise, not under Reduce Motion). Pages scroll
 * under it. In the Windows app "Aktualisieren" stands over the bar while there is no note (`RefreshButton`; a sidebar has its
 * own). There F5 works in a sheet too, which covers the pages: the sheet then shows the note at its foot (`SheetSyncNote`).
 */
export function SyncNoteView({ place }: { place: NotePlace }) {
  const sheet = place.kind === "sheet";
  const { refresh, interactive } = useSnapshotSelector(
    (s) => ({ refresh: s.connections.refresh, interactive: s.connections.uniLogin.interactive }),
    shallowEqual,
  );
  const note = useSyncNote(refresh, !sheet);
  const theme = useTheme();
  const { colors } = theme;
  const { edge } = useLayout();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const desktop = desktopScreens();
  const shown = useRef(new Animated.Value(0)).current;
  // The last note stays drawn while it fades out.
  const [drawn, setDrawn] = useState<SyncNote | null>(null);
  useEffect(() => {
    if (note) setDrawn(note);
    Animated.timing(shown, { toValue: note ? 1 : 0, duration: 200, useNativeDriver: true }).start(({ finished }) => {
      if (finished && !note) setDrawn(null);
    });
  }, [note, shown]);
  const at = noteAt(place, { edge, width: screen.width - insets.left - insets.right, bottom: insets.bottom });
  const beside = place.kind === "foot" || (place.kind === "pages" && place.form === "narrow");
  const shows = capsule({
    desktop,
    place: beside ? "sidebar" : sheet ? "sheet" : "pages",
    note: drawn !== null,
    running: refresh.running,
  });
  if (shows === "button") return <RefreshButton at={{ ...at, width: "auto" }} />;
  if (shows !== "note" || !drawn) return null;
  const mark =
    drawn.kind === "done" ? MARK.done : drawn.kind === "problem" ? (drawn.failed ? MARK.failed : MARK.partial) : null;
  const share = drawn.kind === "loading" ? drawn.share : null;
  const rise = reduceMotion
    ? []
    : [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [SPACE.s, 0] }) }];
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityRole={drawn.kind === "loading" ? "progressbar" : "text"}
      accessibilityValue={share !== null ? { min: 0, max: 100, now: Math.round(share * 100) } : undefined}
      style={[
        styles.note,
        at,
        {
          minHeight: FLOAT_HEIGHT,
          backgroundColor: floatSurface(theme),
          boxShadow: floatShadow(theme),
        },
        { opacity: shown, transform: rise },
      ]}
    >
      {mark ? <Icon name={mark.symbol} size={ICON.symbol} color={colors[mark.tone]} weight="semibold" /> : null}
      <View style={styles.body}>
        <Txt variant="meta" tone={mark?.tone === "good" || !mark ? "text" : mark.tone} tabular>
          {noteText(drawn, interactive)}
        </Txt>
        {drawn.kind === "loading" ? <NoteBar share={share} reduceMotion={reduceMotion} /> : null}
      </View>
    </Animated.View>
  );
}

const SHEET: NotePlace = { kind: "sheet" };

/**
 * The Windows app's sync note over a sheet (`SheetFloatProvider`): F5 in a sheet's field refreshes, and the pages' note lies under
 * the sheet, whose own takes over as the sheet closes.
 */
export function SheetSyncNote() {
  return <SyncNoteView place={SHEET} />;
}

/**
 * The bar: filled to `share`, moving there smoothly (at once under Reduce Motion), or, while nothing answered yet, a part that
 * sweeps across (still and half-tone under Reduce Motion).
 */
function NoteBar({ share, reduceMotion }: { share: number | null; reduceMotion: boolean }) {
  const { colors } = useTheme();
  const sweep = useRef(new Animated.Value(0)).current;
  const filled = useRef(new Animated.Value(share ?? 0)).current;
  const [track, setTrack] = useState(0);
  const open = share === null;
  useEffect(() => {
    if (share === null) return;
    if (reduceMotion) filled.setValue(share);
    else
      Animated.timing(filled, {
        toValue: share,
        duration: FILL_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
  }, [share, reduceMotion, filled]);
  useEffect(() => {
    if (!open || reduceMotion) return;
    let live = true;
    const pass = () => {
      sweep.setValue(0);
      Animated.timing(sweep, {
        toValue: 1,
        duration: 1400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (live && finished) pass();
      });
    };
    pass();
    return () => {
      live = false;
      sweep.stopAnimation();
      sweep.setValue(0);
    };
  }, [open, reduceMotion, sweep]);
  const part = track * SWEEP;
  const move = [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-part, track] }) }];
  return (
    <View
      style={[styles.track, { backgroundColor: colors.track }]}
      onLayout={(event) => setTrack(event.nativeEvent.layout.width)}
    >
      {open ? (
        <Animated.View
          style={[
            styles.fill,
            { width: part, backgroundColor: colors.progress },
            reduceMotion ? styles.still : { transform: move },
          ]}
        />
      ) : (
        <Animated.View
          style={[
            styles.fill,
            {
              width: track,
              backgroundColor: colors.progress,
              transform: [{ translateX: filled.interpolate({ inputRange: [0, 1], outputRange: [-track, 0] }) }],
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.s,
    paddingHorizontal: SPACE.l,
    paddingVertical: SPACE.s,
  },
  body: { flex: 1, gap: 5 },
  track: { height: BAR, borderRadius: RADIUS.pill, overflow: "hidden" },
  fill: { height: BAR, borderRadius: RADIUS.pill },
  still: { position: "absolute", opacity: 0.5, left: `${Math.round(((1 - SWEEP) / 2) * 100)}%` },
});
