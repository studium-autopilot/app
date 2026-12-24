import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Keyboard, useWindowDimensions, type LayoutChangeEvent, type ScrollView, type View } from "react-native";
import { focusedField, textScale } from "../../ui";
import { afterFrames } from "./coverHold";
import { restForTyping } from "./restForTyping";

/**
 * The step's page once the keyboard is up (`restForTyping`): measured after the stage and the keyboard have taken their room.
 * `room` is what the page adds under the step while the student types; the props go on its scroll view, `heading` on its heading.
 */
export function useTypingPage() {
  const { fontScale } = useWindowDimensions();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const heading = useRef<ComponentRef<typeof View>>(null);
  const size = useRef({ view: 0, content: 0 });
  /** Where to scroll once the room under the step is there. */
  const waiting = useRef<number | null>(null);
  const [room, setRoom] = useState(0);
  const given = useRef(0);
  useEffect(() => {
    const give = (points: number) => {
      given.current = points;
      setRoom(points);
    };
    const rest = () => {
      const page = scroll.current;
      const field = focusedField();
      const content = page?.getInnerViewRef();
      if (!page) return;
      if (!field || !content) return page.scrollToEnd({ animated: true });
      const settle = (end: number) =>
        field.measureLayout(content, (_x, top, _width, height) => {
          const step = { view: size.current.view, content: size.current.content - given.current, heading: end };
          const next = restForTyping(step, { top, bottom: top + height }, textScale("label", fontScale));
          if (next.room > given.current) waiting.current = next.y;
          else page.scrollTo({ y: next.y, animated: true });
          give(next.room);
        });
      if (heading.current) heading.current.measureLayout(content, (_x, y, _width, height) => settle(y + height));
      else settle(0);
    };
    let stop: () => void = () => undefined;
    const events = [
      Keyboard.addListener("keyboardDidShow", () => {
        stop();
        stop = afterFrames(rest);
      }),
      Keyboard.addListener("keyboardDidHide", () => give(0)),
    ];
    return () => {
      stop();
      events.forEach((one) => one.remove());
    };
  }, [fontScale]);
  return {
    heading,
    room,
    page: {
      ref: scroll,
      onLayout: (event: LayoutChangeEvent) => void (size.current.view = event.nativeEvent.layout.height),
      onContentSizeChange: (_width: number, height: number) => {
        size.current.content = height;
        if (waiting.current === null) return;
        scroll.current?.scrollTo({ y: waiting.current, animated: true });
        waiting.current = null;
      },
    },
  };
}
