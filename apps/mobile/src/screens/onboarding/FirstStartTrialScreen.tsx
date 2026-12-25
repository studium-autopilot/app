import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { openTrialStart, startedName } from "../../runtime/arrival";
import { goBack } from "../../runtime/navigation";
import { createFirstStartTrial } from "../../state/firstStartTrial";
import { shallowEqual, StoreProvider, useSnapshotSelector } from "../../state/store";
import { ColourSetProvider, useTheme } from "../../ui";
import { LoginTrialContext } from "../settings/loginTrial";
import { Cover } from "./ArrivalCover";
import { OnboardingScreen } from "./OnboardingScreen";

/**
 * Only on the branch trial/tabs: the first start as a new student sees it, over a store of its own that ends with this page
 * (`firstStartTrial.ts`). After the arrival it leads back to Einstellungen; the swipe from the left edge does at any time.
 */
export function FirstStartTrialScreen() {
  const [store] = useState(createFirstStartTrial);
  useEffect(() => {
    const endStart = openTrialStart();
    return () => {
      endStart();
      void store.close().catch(() => undefined);
    };
  }, [store]);
  return (
    <StoreProvider value={store}>
      <ColourSetProvider value={store.getSnapshot().settings.colourSet}>
        <LoginTrialContext.Provider value>
          <FirstStart />
        </LoginTrialContext.Provider>
      </ColourSetProvider>
    </StoreProvider>
  );
}

function FirstStart() {
  const { colors } = useTheme();
  const { ready, onboarded, connected } = useSnapshotSelector(
    (s) => ({ ready: s.ready, onboarded: s.onboarded, connected: s.connections.uniLogin.userName !== null }),
    shallowEqual,
  );
  const [name, setName] = useState("");
  useLayoutEffect(() => {
    if (onboarded) setName(startedName());
  }, [onboarded]);
  const end = useCallback(() => goBack(), []);
  return (
    <View style={[styles.page, { backgroundColor: colors.bg }]}>
      {!ready ? null : onboarded ? (
        <Cover title={name ? `Willkommen, ${name}.` : "Willkommen."} connected={connected} onEnd={end} />
      ) : (
        <OnboardingScreen />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ page: { flex: 1 } });
