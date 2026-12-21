import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

export interface RingLayer {
  /** 0–1 of the ring, clockwise from the top. */
  share: number;
  colour: string;
}

/**
 * A small ring filled clockwise from the top, layer over layer (Studienreise: the plan pale, what is done full), drawn with
 * Views: each layer is two half discs turned behind half-width clips, and a disc of the background covers the middle. No SVG,
 * so it needs no native module and ships as an update.
 */
export function RingGauge({
  size,
  thickness,
  track,
  layers,
  background,
  children,
}: {
  size: number;
  thickness: number;
  track: string;
  layers: readonly RingLayer[];
  /** The colour behind the ring, for its middle. */
  background: string;
  children?: ReactNode;
}) {
  const inner = size - 2 * thickness;
  return (
    <View style={{ width: size, height: size }}>
      <View pointerEvents="none" style={[styles.fill, { borderRadius: size / 2, backgroundColor: track }]} />
      {layers.map((layer, index) => (
        <Wedge key={index} share={layer.share} size={size} colour={layer.colour} />
      ))}
      <View
        style={[
          styles.middle,
          {
            left: thickness,
            top: thickness,
            width: inner,
            height: inner,
            borderRadius: inner / 2,
            backgroundColor: background,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

/** A slice of a disc from the top, clockwise: the right half turns a left half disc into view, the left half a right one. */
function Wedge({ share, size, colour }: { share: number; size: number; colour: string }) {
  const half = size / 2;
  if (share <= 0) return null;
  if (share >= 1)
    return <View pointerEvents="none" style={[styles.fill, { borderRadius: half, backgroundColor: colour }]} />;
  const right = Math.min(share, 0.5) * 360;
  const left = Math.max(0, share - 0.5) * 360;
  return (
    <>
      <View pointerEvents="none" style={[styles.clip, { left: half, width: half, height: size }]}>
        <View style={[styles.turn, { left: -half, width: size, height: size, transform: [{ rotate: `${right}deg` }] }]}>
          <View
            style={{
              width: half,
              height: size,
              borderTopLeftRadius: half,
              borderBottomLeftRadius: half,
              backgroundColor: colour,
            }}
          />
        </View>
      </View>
      {left > 0 ? (
        <View pointerEvents="none" style={[styles.clip, { left: 0, width: half, height: size }]}>
          <View style={[styles.turn, { left: 0, width: size, height: size, transform: [{ rotate: `${left}deg` }] }]}>
            <View
              style={{
                marginLeft: half,
                width: half,
                height: size,
                borderTopRightRadius: half,
                borderBottomRightRadius: half,
                backgroundColor: colour,
              }}
            />
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 },
  clip: { position: "absolute", top: 0, overflow: "hidden" },
  turn: { position: "absolute", top: 0 },
  middle: { position: "absolute", alignItems: "center", justifyContent: "center" },
});
