import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import type { RoadArt } from "../world/art";
import { atRest } from "../world/atRest";
import type { Camera } from "../world/camera";
import { shotOf, type Frame } from "../world/shots";
import type { WorldView } from "../world/view";
import type { Look } from "./useLook.web";

/** How long the first picture takes to come clear, in ms. */
const CLEARS = 420;

/**
 * How the road comes where a worker draws it, behind a page that has long been there: as its first picture, and once that has come
 * clear it begins to move. The picture and the road are the same canvas, so nothing takes another's place.
 */
export function useDawn(input: {
  /** The road of the first page, as soon as it is laid. */
  art: RoadArt | null;
  look: Look;
  frame: Frame;
  /** Where the camera stands then, and today's column. */
  cam: Camera;
  today: number;
  still: boolean;
  /** A list stands on the page meanwhile: it needs the page for itself. */
  hidden: boolean;
}): { stands: boolean; ready: boolean; never: boolean; picture: ReactNode; lift: (atOnce: boolean) => void } {
  const { art, look, frame, cam, today, still, hidden } = input;
  const [comes, setComes] = useState<"soon" | "stands" | "never">("soon");
  const [ready, setReady] = useState(false);
  const laid = art !== null;
  useEffect(() => {
    if (!art) return;
    const at = (from: Camera, more: Partial<WorldView>) => ({
      ...{ view: atRest(frame, from, more), sunk: 0, act: 0 },
      lanes: [{ x: 0, art, fresh: true }],
    });
    const { cam: page } = shotOf("start", frame, { today, lane: 0, words: 0 });
    const coming = [at(cam, { open: 0, boxes: 0 }), at(page, { open: 0.6, boxes: 0.3 }), at(page, {})];
    void look
      .stage()
      .stand(at(cam, still ? {} : { open: 0, boxes: 0 }), coming)
      .then((stands) => setComes(stands ? "stands" : "never"));
    // Once, for the first page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laid]);
  useEffect(() => {
    if (comes !== "stands") return;
    const id = setTimeout(() => setReady(true), CLEARS);
    return () => clearTimeout(id);
  }, [comes]);
  return {
    ...{ stands: comes === "stands", ready, never: comes === "never" },
    picture: laid ? <Drawn element={look.stage().element} shown={comes === "stands" && !hidden} /> : null,
    lift: () => undefined,
  };
}

/** The worker's canvas on the page. */
function Drawn({ element, shown }: { element: HTMLCanvasElement; shown: boolean }) {
  const place = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    Object.assign(element.style, { width: "100%", height: "100%", display: "block" });
    (place.current as unknown as HTMLElement | null)?.append(element);
  }, [element]);
  return (
    <View
      ref={place}
      style={[StyleSheet.absoluteFill, styles.clears, { opacity: shown ? 1 : 0 }]}
      pointerEvents="none"
      accessible={false}
    />
  );
}

const styles = StyleSheet.create({
  clears: { transitionProperty: "opacity", transitionDuration: CLEARS } as ViewStyle,
});
