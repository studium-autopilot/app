import { useNavigation, useRoute } from "expo-router/react-navigation";
import { useState, type ReactNode } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

/**
 * Pages opened over a half-written mail or a learning round (a tapped notification's): iOS shows that second set of pages as a
 * card, which begins below the status bar. The screen's own insets would lay the band for the clock over the page's title and its
 * way back, so the card measures its own. Told once as it opens, so that what lies under it can close without the pages starting anew.
 */
export function CardInsets({ children }: { children: ReactNode }) {
  const { key } = useRoute();
  const navigation = useNavigation();
  const [card] = useState(() => Platform.OS === "ios" && navigation.getState()?.routes[0]?.key !== key);
  return card ? <SafeAreaProvider>{children}</SafeAreaProvider> : children;
}
