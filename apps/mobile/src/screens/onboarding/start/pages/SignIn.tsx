import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { desktopScreens } from "../../../../native/desktopPlatform";
import { eduVpnLink } from "../../../../runtime/eduVpn";
import {
  BareField,
  Icon,
  ICON,
  passwordAutoComplete,
  PRESSED_OPACITY,
  SPACE,
  Txt,
  TYPE,
  useTheme,
  type FieldRef,
} from "../../../../ui";
import { RADIUS } from "../../../../ui/tokens";
import { PASSWORD_PROMISE, type UniLogin } from "../../../settings/UniLoginForm";
import type { Reach } from "../model/reading";
import { Key, KeyBody } from "../parts/Key";
import { barPlace, headTop, NARROW, overBar, SIDE, titleLine, titleSize, underTitle } from "../parts/place";
import { LEAVE, Show } from "../parts/Show";
import type { Frame } from "../world/shots";

export interface SignInProps {
  on: boolean;
  /** On its way or accepted: the form is empty again, and stays until iOS has seen that. */
  sent: boolean;
  still: boolean;
  frame: Frame;
  /** How high the keyboard stands: the slab stands on it. */
  lift: SharedValue<number>;
  login: UniLogin;
  reach: Reach;
  onVpn: () => void;
  /** Signs in all the same: the university may be slow to answer, and the demo needs none. */
  onAnyway: () => void;
  /** Where these words end on the screen: over the road the mark flies between them and the town. */
  onFoot: (y: number) => void;
}

/** What stands over the road, by where the student is. Said before a password is typed, and never as an error. */
export function signInWords(reach: Reach): { title: string; text: string; short: string } {
  if (reach === "outside")
    return {
      title: "Du bist gerade nicht im Uni-Netz.",
      text: "ILIAS und Alma antworten nur dort oder über eduVPN. Das geht auch später.",
      short: "ILIAS und Alma antworten nur dort oder über eduVPN.",
    };
  if (reach === "offline")
    return {
      title: "Du bist gerade offline.",
      text: "Deinen Studiengang kannst du trotzdem wählen. Verbinden kannst du dich später.",
      short: "Deinen Studiengang kannst du trotzdem wählen.",
    };
  return {
    title: "Mit der Uni verbinden",
    text: "Dann weiß die App, was du studierst, und holt Termine, Abgaben und Unterlagen.",
    short: "Dann weiß die App, was du studierst.",
  };
}

/** The sign-in: one slab of the road's own stuff over the button, and over it the places that only the university can fill. */
export function SignIn({ on, sent, still, frame, lift, login, reach, onVpn, onAnyway, onFoot }: SignInProps) {
  const { colors } = useTheme();
  const { title, text, short } = signInWords(reach);
  const away = reach === "outside" || reach === "offline";
  const bar = barPlace(frame);
  // Over the keyboard there is room for the title and the road: what the page is for has been read by then.
  const read = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, lift.value / 90) }));
  // Large text leaves no room for the title either: the button says the same.
  const headed = useAnimatedStyle(() => ({ opacity: frame.large ? 1 - Math.min(1, lift.value / 90) : 1 }));
  const riding = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.max(0, lift.value - bar.bottom + 14) }],
  }));
  const vpn = eduVpnLink(desktopScreens(), Platform.OS);
  return (
    <>
      <View
        style={[styles.words, { top: headTop(frame) }]}
        pointerEvents="box-none"
        onLayout={(event) => on && onFoot(headTop(frame) + event.nativeEvent.layout.height)}
      >
        <Show key={title} on={on} still={still} order={0}>
          <Animated.View style={headed}>
            <Txt variant="display" style={{ fontSize: titleSize(frame), lineHeight: titleLine(frame) }}>
              {title}
            </Txt>
          </Animated.View>
        </Show>
        <Show key={text} on={on} still={still} order={1} style={styles.under}>
          <Animated.View style={read}>
            <Txt variant="body" style={underTitle(frame)}>
              {frame.width < NARROW ? short : text}
            </Txt>
          </Animated.View>
        </Show>
        {away ? (
          <Show on={on} still={still} order={2} style={styles.anyway}>
            <Pressable
              onPress={onAnyway}
              hitSlop={12}
              accessibilityRole="button"
              style={({ pressed }) => (pressed ? styles.pressed : null)}
            >
              <Txt variant="meta" weight="semibold" style={{ color: colors.accentText }}>
                Trotzdem anmelden
              </Txt>
            </Pressable>
          </Show>
        ) : null}
      </View>
      <Animated.View
        style={[
          styles.slab,
          { left: bar.left, width: bar.width, bottom: overBar(frame) + (frame.large && away ? SECOND : 0) },
          riding,
        ]}
        pointerEvents="box-none"
      >
        <Show on={on && !away} early={sent} still={still} after={240}>
          <Fields on={on} sent={sent} login={login} />
        </Show>
        {away ? (
          <Show on={on} still={still} after={320}>
            {reach === "outside" ? <Key tone="plain" label={vpn.label} onPress={onVpn} /> : null}
          </Show>
        ) : null}
        {login.remedy && !away ? (
          <Show on={on} still={still}>
            <View style={[styles.remedy, { backgroundColor: colors.bg }]}>{login.remedy}</View>
          </Show>
        ) : null}
      </Animated.View>
    </>
  );
}

/** In large text the button under it ("Studiengang selbst wählen") takes a second line. */
const SECOND = 30;
/** As large as the promise gets: with more, the fields it stands under had no room over the keyboard. */
const PROMISE = 1.5;
const FIELD_HIGH = 52;

function Fields({ on, sent, login }: Pick<SignInProps, "on" | "sent" | "login">) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const password = useRef<FieldRef>(null);
  const { userName, onUserName, password: secret, onPassword, problem } = login.form;
  // What the page goes on showing then: the name, and as many dots as the password had. Never the password itself.
  const [shown, setShown] = useState({ name: "", dots: 0 });
  if (!sent && (shown.name !== userName || shown.dots !== secret.length))
    setShown({ name: userName, dots: secret.length });
  // Once the page has faded the fields are empty and ordinary: iOS would offer to save what stands in them, over the student's own
  // week, and that is dots. The app keeps the password itself.
  const [cleared, setCleared] = useState(false);
  if (!sent && cleared) setCleared(false);
  useEffect(() => {
    if (!sent) return;
    const id = setTimeout(() => setCleared(true), LEAVE + 60);
    return () => clearTimeout(id);
  }, [sent]);
  const less = PROMISE / Math.min(2, fontScale);
  const promised = less < 1 ? { fontSize: TYPE.meta * less, lineHeight: TYPE.meta * less * 1.35 } : null;
  const common = {
    ...{ autoCapitalize: "none" as const, autoCorrect: false, height: FIELD_HIGH },
    editable: on && !sent && !login.connect.busy,
  };
  const line = <View style={[styles.line, { backgroundColor: colors.border }]} />;
  return (
    <KeyBody tone="plain">
      <BareField
        {...common}
        name="Benutzername"
        value={cleared ? "" : sent ? shown.name : userName}
        onChangeText={onUserName}
        textContentType={cleared ? "none" : "username"}
        autoComplete={cleared ? "off" : "username"}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => password.current?.focus()}
      />
      {line}
      <BareField
        {...common}
        ref={password}
        name="Passwort"
        value={cleared ? "" : sent ? "x".repeat(shown.dots) : secret}
        onChangeText={onPassword}
        secureTextEntry={!cleared}
        textContentType={cleared ? "none" : "password"}
        autoComplete={cleared ? "off" : passwordAutoComplete(Platform.OS)}
        returnKeyType="go"
        onSubmitEditing={login.connect.onPress}
      />
      {line}
      <View style={styles.promise}>
        <Icon
          name={problem ? "exclamationmark.triangle" : "lock.fill"}
          size={ICON.symbol}
          color={problem ? colors.bad : colors.accentText}
        />
        <View style={styles.said} accessibilityLiveRegion="polite">
          <Txt variant="meta" tone={problem ? "bad" : "text"} style={promised}>
            {problem ?? PASSWORD_PROMISE}
          </Txt>
        </View>
      </View>
    </KeyBody>
  );
}

const styles = StyleSheet.create({
  words: { position: "absolute", left: SIDE, right: SIDE, maxWidth: 560 },
  under: { marginTop: SPACE.xs },
  anyway: { marginTop: SPACE.s, alignSelf: "flex-start" },
  pressed: { opacity: PRESSED_OPACITY },
  slab: { position: "absolute", gap: SPACE.s },
  line: { height: StyleSheet.hairlineWidth, marginLeft: 18 },
  promise: { flexDirection: "row", gap: SPACE.s, paddingHorizontal: 18, paddingVertical: 11, alignItems: "center" },
  said: { flex: 1 },
  remedy: { borderRadius: RADIUS.key },
});
