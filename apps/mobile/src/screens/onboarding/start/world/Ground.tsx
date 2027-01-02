import { Canvas, Picture, Skia } from "@shopify/react-native-skia";
import { useDerivedValue } from "react-native-reanimated";
import type { Look } from "../ground/useLook";
import { drawGround } from "./drawGround";
import { frameOf, type GroundPage } from "./frame";
import type { World } from "./useWorld";

export interface GroundProps extends GroundPage {
  world: World;
  look: Look;
}

/** The ground, drawn anew for every frame in which the camera or something on it moves, and in no other. */
export function Ground({ world, look, width, height, under, foot, lift, words }: GroundProps) {
  const paints = look.paints();
  const picture = useDerivedValue(() => {
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height));
    drawGround(canvas, paints, frameOf(world, { width, height, under, foot, lift, words }));
    return recorder.finishRecordingAsPicture();
  });
  return (
    <Canvas style={styles.canvas} pointerEvents="none">
      <Picture picture={picture} />
    </Canvas>
  );
}

// One object, not a list: in the browser the canvas is an element of the page, which takes no lists.
const styles = {
  canvas: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "transparent" },
} as const;
