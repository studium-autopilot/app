import {
  DarkTheme,
  DefaultTheme,
  router,
  Stack,
  ThemeProvider,
  useRootNavigationState,
  type ErrorBoundaryProps,
} from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Appearance, AppState, Platform, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { signalScreenshotReady } from "../src/debug/screenshotReady";
import {
  desktopScreens,
  keepRefreshing,
  onNotificationOpened,
  onWindowClosing,
  pageDrawn,
  setWindowAppearance,
  useWindowShown,
} from "../src/native/desktopPlatform";
import { useConnectionAlerts } from "../src/screens/settings/useConnectionAlerts";
import { ArrivalCover } from "../src/screens/onboarding/ArrivalCover";
import { SheetSyncNote } from "../src/screens/shell/SyncNote";
import { CrashScreen, RenderGuard } from "../src/screens/shared/CrashScreen";
import { StartFailure } from "../src/screens/shared/StartFailure";
import { registerBackgroundRefresh } from "../src/services/backgroundTask";
import { store } from "../src/state/current";
import { shallowEqual, StoreProvider, useActions, useSnapshotSelector } from "../src/state/store";
import { useArrival } from "../src/runtime/arrival";
import { copyText } from "../src/platform/copyText";
import { FallbackStatusBar } from "../src/runtime/FallbackStatusBar";
import { readLaunchArgs } from "../src/runtime/launchArgs";
import { goBack, openPage } from "../src/runtime/navigation";
import { deepLinkStack } from "../src/runtime/pages";
import { holdStartLink, startLinkShown, takeStartLink, useStartLink } from "../src/runtime/startLink";
import { firstStartBar, rootStackOptions } from "../src/runtime/stackOptions";
import { windowColorScheme } from "../src/runtime/systemAppearance";
import { useBackKeys } from "../src/runtime/usePageKeys";
import {
  ColourSetProvider,
  CopyProvider,
  DialogHost,
  SheetFloatProvider,
  ToastProvider,
  useAppFonts,
  useLayout,
  usePosterUp,
  useTheme,
  WayBackProvider,
  WebChrome,
} from "../src/ui";

void SplashScreen.preventAutoHideAsync();

/** A chevron's and a sheet's way back; a press hands its event over, which is no page to go to. */
const goToWhereItBelongs = () => goBack();

/** The splash stays at most this long, even if the store never reports ready (the screen then shows the page colour). */
const SPLASH_LIMIT_MS = 12_000;

/**
 * Expo Router's boundary around this layout: a throw the inner guard can't catch (in the providers themselves) shows the crash
 * screen instead of a blank app.
 */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return <CrashScreen onRetry={() => void retry()} />;
}

export default function RootLayout() {
  const shown = useWindowShown();
  useEffect(() => {
    void registerBackgroundRefresh();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void store.foreground();
      if (state === "background") void store.background();
    });
    // The Windows app's window closing: what waits for the sync goes now, as when it is hidden; the main process waits at most 5 s.
    const stopClosing = onWindowClosing(() => store.background());
    const stopOpening = onNotificationOpened(holdStartLink);
    return () => {
      subscription.remove();
      stopClosing();
      stopOpening();
    };
  }, []);
  if (!shown) return null;
  return (
    <SafeAreaProvider>
      <StoreProvider value={store}>
        <ColourSetScope>
          <CopyProvider value={copyText}>
            <ToastProvider>
              {/* The Windows app refreshes by key in a sheet too, so its sheets show the sync note; iOS's show nothing more. */}
              <SheetFloatProvider value={desktopScreens() ? SheetSyncNote : null}>
                {/* A screen that throws while drawing shows the crash screen in the app's colours, never a blank app. */}
                <RenderGuard>
                  <WayBackProvider value={goToWhereItBelongs}>
                    <AppStack />
                  </WayBackProvider>
                </RenderGuard>
              </SheetFloatProvider>
              {/* Android's action sheets and prompts (`ui/actionSheet`, `ui/prompt`), and the Windows app's alerts too; iOS shows the system's. */}
              <DialogHost />
              {/* The scroll bars and the focus ring in the app's colours, on the web and in the Windows app only. */}
              <WebChrome />
            </ToastProvider>
          </CopyProvider>
        </ColourSetScope>
      </StoreProvider>
    </SafeAreaProvider>
  );
}

/** The colour set chosen in Einstellungen, for every screen and the toasts; the default (`DEFAULT_COLOUR_SET`) until the store has loaded. */
function ColourSetScope({ children }: { children: ReactNode }) {
  const colourSet = useSnapshotSelector((s) => s.settings.colourSet);
  return <ColourSetProvider value={colourSet}>{children}</ColourSetProvider>;
}

function AppStack() {
  const { ready, failed, onboarded, appearance, refreshRunning } = useSnapshotSelector(
    (s) => ({
      ready: s.ready,
      failed: s.failed,
      onboarded: s.onboarded,
      appearance: s.settings.appearance,
      refreshRunning: s.connections.refresh.running,
    }),
    shallowEqual,
  );
  const actions = useActions();
  const theme = useTheme();
  const { colors } = theme;
  const fontsReady = useAppFonts();
  const { regular } = useLayout();
  // The arrival's cover, or a page that is a poster: the system's bar is light on both.
  const arrival = useArrival() !== null;
  const poster = usePosterUp();
  // "Neue Verbindung" for the AI connector, on any screen.
  useConnectionAlerts();
  // The Windows app: Esc and Alt + Left go back, as the back swipe does.
  useBackKeys(desktopScreens());
  // Read once: the launch arguments don't change while the app runs.
  const [args] = useState(readLaunchArgs);
  const demoStarted = useRef(false);
  const routed = useRef(false);
  const [routeOpened, setRouteOpened] = useState(false);
  // The demo flag holds the cover only until its sign-in answered: a refused one, and "Demo beenden" after it, show the first
  // start instead of a cover that never ends.
  const [demoAnswered, setDemoAnswered] = useState(false);
  const waiting = !fontsReady || (failed === null && (!ready || (args.demo && !onboarded && !demoAnswered)));

  // The Windows app: nothing to refresh before the first start, nor after "Demo beenden".
  useEffect(() => {
    if (ready) keepRefreshing(onboarded);
  }, [ready, onboarded]);

  useEffect(() => {
    // react-native-web has no setColorScheme; the Windows app's window takes Darstellung instead.
    Appearance.setColorScheme?.(windowColorScheme(appearance));
    setWindowAppearance(appearance);
  }, [appearance]);

  useEffect(() => {
    if (!waiting) {
      void SplashScreen.hideAsync();
      pageDrawn();
      return;
    }
    const id = setTimeout(() => void SplashScreen.hideAsync(), SPLASH_LIMIT_MS);
    return () => clearTimeout(id);
  }, [waiting]);

  // Simulator screenshots: `-saDemo 1` signs a fresh install in to the demo university, `-saRoute /termine` opens a screen.
  // Decided once, at the first ready snapshot: an install already set up (the demo of an earlier launch) keeps what it has, so
  // "Demo beenden" later shows the first start instead of signing in to the demo again.
  useEffect(() => {
    if (!ready || !args.demo || demoStarted.current) return;
    demoStarted.current = true;
    if (onboarded) setDemoAnswered(true);
    // The store publishes the signed-in snapshot before the promise resolves, so a successful sign-in never shows the first start.
    else void actions.account.saveUniLogin("demo", "demo").finally(() => setDemoAnswered(true));
  }, [ready, onboarded, args.demo, actions]);

  useEffect(() => {
    const route = args.route;
    if (!fontsReady || !ready || !onboarded || !route || route === "/" || routed.current) return;
    routed.current = true;
    // A detail screen opens the way taps do: its page first, then the detail. Pushed straight from launch, a screen's bar was
    // not laid out yet and the large title sat a bar height too low.
    const stack = deepLinkStack(route);
    const ids = stack.map((href, i) => setTimeout(() => router.push(href as never), 50 + i * 650));
    // The last push has animated in by the time the next one would start.
    ids.push(setTimeout(() => setRouteOpened(true), 50 + stack.length * 650));
    return () => ids.forEach(clearTimeout);
  }, [fontsReady, ready, onboarded, args.route]);

  // The launched screen is ready for its screenshot once the splash has faded, a route's screens are pushed and a refresh has
  // finished (the demo's first one brings the documents and the timetable's changes; a screenshot run that ended it early would
  // never see them). The demo sign-in answers only after its refresh is running: a snapshot from during the sign-in (a foreground
  // event) shows the demo student but no refresh yet.
  useEffect(() => {
    const routing = args.route && args.route !== "/" && onboarded;
    if (waiting || (args.demo && !demoAnswered) || (routing && !routeOpened) || refreshRunning) return;
    const id = setTimeout(signalScreenshotReady, 400);
    return () => clearTimeout(id);
  }, [waiting, args.demo, demoAnswered, onboarded, refreshRunning, args.route, routeOpened]);

  const navTheme = useMemo(() => {
    const base = theme.scheme === "dark" ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.accentText,
        background: colors.bg,
        card: colors.bg,
        text: colors.text,
        border: colors.border,
      },
    };
  }, [theme.scheme, colors]);

  // Sheets draw their own bar (SheetScreen): the native form-sheet header overlapped the first field.
  const sheet = {
    presentation: "formSheet",
    headerShown: false,
    sheetGrabberVisible: true,
    contentStyle: { backgroundColor: colors.bg },
  } as const;

  // Under the splash: a screen drawn before the display serif is registered would keep the system font in its titles.
  if (!fontsReady) return null;

  return (
    <ThemeProvider value={navTheme}>
      {/* The screens draw the system's bar (`rootStackOptions`). */}
      <FallbackStatusBar scheme={theme.scheme} />
      <Stack screenOptions={rootStackOptions(theme, regular, arrival || poster)}>
        {/* Explicit redirects: before the store is ready `onboarded` reads false, and without them the router fell back to the
            first unguarded route, the Uni-Login sheet, and stayed there after the start. */}
        <Stack.Protected guard={onboarded} redirectTo="/einrichtung">
          <Stack.Screen name="(seiten)" />
          <Stack.Screen name="termin-neu" options={{ ...sheet, title: "Neuer Termin" }} />
          <Stack.Screen name="mail-neu" options={{ ...sheet, title: "Neue Mail" }} />
          <Stack.Screen name="sitzung" options={{ ...sheet, title: "Lehrveranstaltung" }} />
          <Stack.Screen name="gruppe" options={{ ...sheet, title: "Deine Gruppe" }} />
          <Stack.Screen name="karte" options={{ ...sheet, title: "Neue Karte" }} />
          <Stack.Screen name="import" options={{ ...sheet, title: "Importieren" }} />
          <Stack.Screen name="ki-stapel" options={{ ...sheet, title: "Kartenstapel" }} />
          <Stack.Screen name="kapitel" options={{ ...sheet, title: "Kapitel" }} />
          <Stack.Screen name="modulstatus" options={{ ...sheet, title: "Status" }} />
          <Stack.Screen name="lernsitzung" options={{ presentation: "fullScreenModal", headerShown: false }} />
          <Stack.Screen name="studiengang" options={{ ...sheet, title: "Studiengang" }} />
          <Stack.Screen name="teilfach" options={{ ...sheet, title: "Nebenfach" }} />
          <Stack.Screen name="urlaubssemester" options={{ ...sheet, title: "Urlaubssemester" }} />
          <Stack.Screen name="zielnote" options={{ ...sheet, title: "Zielnote" }} />
          <Stack.Screen name="vorname" options={{ ...sheet, title: "Vorname" }} />
          <Stack.Screen name="quellen" options={{ ...sheet, title: "Quellen und Interessen" }} />
          <Stack.Screen name="aktualisierungen" options={{ ...sheet, title: "Aktualisierungen" }} />
          <Stack.Screen name="lizenzen" options={{ ...sheet, title: "Lizenzen" }} />
          <Stack.Screen name="ki-assistent" options={{ ...sheet, title: "KI-Assistent verbinden" }} />
          <Stack.Screen name="ki-bestaetigen" options={{ ...sheet, title: "Anmeldung bestätigen" }} />
          {/* Behind the first start: a link from outside opened them before it, with no student to copy or sync for. */}
          <Stack.Screen name="eigener-server" options={{ ...sheet, title: "Eigener Server" }} />
          <Stack.Screen name="abgleich" options={{ ...sheet, title: "Über unseren Server" }} />
        </Stack.Protected>
        <Stack.Protected guard={!onboarded} redirectTo="/">
          {/* Its own bar: the progress and the way back, on the dark stage, so the system's bar is light on it in both schemes. */}
          <Stack.Screen
            name="einrichtung"
            options={{
              headerShown: false,
              title: "Willkommen",
              statusBarStyle: firstStartBar(theme.scheme, failed !== null, Platform.OS),
            }}
          />
          {/* The Windows app's welcome only ("Ich nutze die App schon auf einem anderen Gerät"): a link can't open it on iOS. */}
          <Stack.Protected guard={desktopScreens()} redirectTo="/">
            <Stack.Screen name="verbinden" options={{ ...sheet, title: "Mit deinen Geräten verbinden" }} />
          </Stack.Protected>
        </Stack.Protected>
        <Stack.Screen name="uni-login" options={{ ...sheet, title: "Uni-Login" }} />
        {/* Outside both groups, so a sheet of either may open it. */}
        <Stack.Screen name="wunsch" options={{ ...sheet, title: "Fehlt etwas?" }} />
      </Stack>
      <StartLinkOpener storeReady={ready} onboarded={onboarded} />
      <ArrivalCover />
      {failed ? <StartFailure kind={failed} /> : null}
      {waiting ? <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} /> : null}
    </ThemeProvider>
  );
}

/**
 * A link from outside on Android (`startLink.ts`; a tapped notification is one, plugins/android/notifications), or a clicked
 * notification of the Windows app (`onNotificationOpened`): its page is pushed
 * the way a launch route is, over the page or sheet the student is on, once the store knows the student is set up and the root
 * navigator has its state, not on a timer alone (A8-1: a push before it threw, and the app stayed white). Before the first start
 * there is none to open. A component of its own, so the root state it reads re-renders only it, not the stack.
 */
function StartLinkOpener({ storeReady, onboarded }: { storeReady: boolean; onboarded: boolean }) {
  const startLink = useStartLink();
  const navigatorKey = useRootNavigationState()?.key;
  useEffect(() => {
    if (storeReady && onboarded) startLinkShown();
  }, [storeReady, onboarded]);
  useEffect(() => {
    if (!storeReady || startLink === null) return;
    const pages = takeStartLink({ key: navigatorKey });
    if (!pages || !onboarded) return;
    // Spaced as a launch route is, each after the one before has animated in: pushed in the same moment the navigator is ready,
    // a page under its detail was lost at a cold start, and Back from the detail led to Heute. Heute itself is never pushed: it
    // would lie over the open page a second time.
    pages.forEach((href, i) =>
      setTimeout(() => (href === "/" ? openPage("/") : router.push(href as never)), 50 + i * 650),
    );
  }, [storeReady, onboarded, startLink, navigatorKey]);
  return null;
}
