import { router, usePathname } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { closestPage } from "../src/runtime/pages";
import { useTheme } from "../src/ui";

/**
 * An address the app doesn't know opens the page it lies under, or Heute, in place of Expo Router's English "Unmatched Route",
 * which stayed in front of every link opened after it. Back to the page where it is open already, so it isn't there twice.
 */
export default function UnknownPage() {
  const page = closestPage(usePathname());
  const { colors } = useTheme();
  useEffect(() => router.dismissTo(page as never), [page]);
  return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
}
