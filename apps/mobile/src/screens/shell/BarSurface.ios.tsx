import { Host, Spacer, VStack } from "@expo/ui/swift-ui";
import { background, frame, glassEffect, shapes } from "@expo/ui/swift-ui/modifiers";
import { StyleSheet, View } from "react-native";
import { useTheme } from "../../ui";
import { GLASS, glassTint } from "./glass";

/** What the bar stands on: iOS 26's glass in the frontmost surface's tint, before it the material the system's bars had. */
export function BarSurface() {
  const theme = useTheme();
  const glass = GLASS
    ? glassEffect({ glass: { variant: "regular", tint: glassTint(theme) }, shape: "capsule" })
    : background({ type: "material", material: "regular" }, shapes.capsule());
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false}>
      {/* The bar reaches into the home indicator's room, which SwiftUI would leave free: the glass ended 12 pt above its edge. */}
      <Host colorScheme={theme.scheme} style={StyleSheet.absoluteFill} ignoreSafeArea="all">
        <VStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), glass]}>
          <Spacer />
        </VStack>
      </Host>
    </View>
  );
}
