import { createContext, useContext, useEffect, useRef, type ComponentRef } from "react";
import { Keyboard, useWindowDimensions, type LayoutChangeEvent, type ScrollView, type View } from "react-native";
import { focusedField, SPACE, textScale } from "../../../ui";
import { afterFrames } from "../coverHold";

/** The page's last points fade out under its foot. */
export const FOOT_FADE = SPACE.xl;

/** A label over its field at the default text size, with its gap. */
const LABEL = 26;

/**
 * Where the page rests while the student types into a field from `top` to `bottom`: at its top while the field is in sight there,
 * else with the field as low as it can stand (`below`: with what must be read under it), and the title whole or away. `lift`: the field goes to the top, what it finds under it.
 */
export function followTo(
  page: { view: number; content: number; heading: number },
  field: { top: number; bottom: number },
  { label, lift, below }: { label: number; lift: boolean; below: number },
): number {
  const reach = Math.max(0, page.content - page.view);
  if (lift) return Math.min(reach, Math.max(0, field.top - SPACE.xl));
  const low = field.bottom + FOOT_FADE + SPACE.l + below - page.view;
  if (low <= 0) return 0;
  return Math.min(reach, field.top - label - SPACE.s, Math.max(low, page.heading));
}

/** The page of the step on screen, for its parts: back to its top once a long list has folded, and to a field being typed in. */
export interface PageMoves {
  toTop: () => void;
  follow: () => void;
}
export const PageMovesContext = createContext<PageMoves>({ toTop: () => undefined, follow: () => undefined });
export const usePageMoves = () => useContext(PageMovesContext);

/** Moves the step's page so the field being typed in stays in sight over the keyboard. */
export function useFollow(lift: boolean, below: number) {
  const { fontScale } = useWindowDimensions();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const heading = useRef<ComponentRef<typeof View>>(null);
  const size = useRef({ view: 0, content: 0 });
  const up = useRef(false);
  const run = useRef<() => void>(() => undefined);
  run.current = () => {
    const page = scroll.current;
    const field = focusedField();
    const content = page?.getInnerViewRef();
    if (!page || !field || !content) return;
    const settle = (end: number) =>
      field.measureLayout(content, (_x, top, _width, height) =>
        page.scrollTo({
          y: followTo(
            { ...size.current, heading: end },
            { top, bottom: top + height },
            {
              label: LABEL * textScale("label", fontScale),
              lift,
              below: below * textScale("label", fontScale),
            },
          ),
          animated: true,
        }),
      );
    if (heading.current) heading.current.measureLayout(content, (_x, y, _width, height) => settle(y + height));
    else settle(0);
  };
  useEffect(() => {
    let stop: () => void = () => undefined;
    const events = [
      Keyboard.addListener("keyboardDidShow", () => {
        up.current = true;
        stop();
        stop = afterFrames(() => run.current());
      }),
      Keyboard.addListener("keyboardDidHide", () => void (up.current = false)),
    ];
    return () => {
      stop();
      events.forEach((one) => one.remove());
    };
  }, []);
  return {
    heading,
    moves: {
      toTop: () => scroll.current?.scrollTo({ y: 0, animated: false }),
      follow: () => void (up.current && afterFrames(() => run.current())),
    } satisfies PageMoves,
    page: {
      ref: scroll,
      // The keyboard also grows while it is up, by its row for passwords.
      onLayout: (event: LayoutChangeEvent) => {
        const { height } = event.nativeEvent.layout;
        const changed = height !== size.current.view;
        size.current.view = height;
        if (changed && up.current) afterFrames(() => run.current());
      },
      onContentSizeChange: (_width: number, height: number) => void (size.current.content = height),
    },
  };
}
