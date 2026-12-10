import { useRef, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import { keepParts, type LineRoom } from "./keep";
import type { Face } from "./textWidth";

/** How a place sets its text in a room (`keepParts` for a meta line, `breakJoints` for a title); without one, as it is. */
export type Shape = (text: string, room?: LineRoom) => string;

const keptLine: Shape = (text, room) => keepParts(text, undefined, room);

/** A text of a line `keepParts` keeps, and the face it is drawn in. */
export interface KeptText {
  text: string;
  face?: Face;
}

/**
 * The room a kept line has, measured on the view it is set in (`onLayout`), for `keepParts`' `room`: at large text sizes a
 * part of 24 letters kept whole ran wider than a phone row's text and broke inside a word ("Neue Aula, Au-/dimax"). `room` is
 * null while every part kept whole fits, nearly always at the default text size, so such a row is drawn once, as before.
 * `shape`: how the place sets its text in the room, `keepParts` by default.
 */
export function useLineRoom(
  texts: readonly KeptText[],
  size: number,
  shape: Shape = keptLine,
): { room: (face?: Face) => LineRoom | undefined; onLayout: (event: LayoutChangeEvent) => void } {
  const measured = useRef<number | null>(null);
  // Only what changes the line re-renders: the width while it is tight, null while it isn't.
  const [, setTight] = useState<number | null>(null);
  const tightAt = (width: number | null) =>
    width !== null && texts.some(({ text, face }) => shape(text, { width, size, face }) !== shape(text)) ? width : null;
  const width = tightAt(measured.current);
  return {
    room: (face) => (width === null ? undefined : { width, size, face }),
    onLayout: (event) => {
      measured.current = event.nativeEvent.layout.width;
      setTight(tightAt(measured.current));
    },
  };
}
