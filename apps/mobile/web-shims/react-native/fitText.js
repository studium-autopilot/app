/**
 * `adjustsFontSizeToFit` for the web export (the harness and the Windows app): react-native-web ignores it, so a one-line text
 * that iOS draws smaller showed cut with "…" ("Quant. Method…" in a week box). `FitText` draws the text at its own size, and
 * where that runs past its box, at the size that fits, down to `minimumFontScale`, as a UILabel does. The line height stays, so
 * the box keeps the height the caller planned (`boxContent` plans the week's lines with that shrink).
 */
import React from "react";
import WebText from "react-native-web/dist/exports/Text";

/** Steps at most: each sets the size the last one's overflow asks for; letters don't shrink quite evenly, so one more settles it. */
const STEPS = 4;
/** Browsers lay out in 64ths of a pixel: a box as wide as its own text can come out this much narrower. */
const ROUNDING = 1 / 64;

/**
 * How wide the text in `node` runs and how wide its box is, to the fraction of a pixel: `scrollWidth` and `clientWidth` are whole,
 * and a text 21.03 px wide in a box of 20.89 "fitted" and lost its end ("S1…" in the semester view).
 */
export function textAndBox(node) {
  const range = node.ownerDocument.createRange();
  range.selectNodeContents(node);
  const { paddingLeft, paddingRight } = node.ownerDocument.defaultView.getComputedStyle(node);
  const padding = (Number.parseFloat(paddingLeft) || 0) + (Number.parseFloat(paddingRight) || 0);
  return { text: range.getBoundingClientRect().width, box: node.getBoundingClientRect().width - padding };
}

/**
 * The share of `size` at which the text in `node` fits its box, at least `least`: 1 where it fits as it is. Reads the layout at
 * each size it tries and leaves the node's own size as it found it.
 */
export function fitScale(node, size, least) {
  const before = node.style.fontSize;
  let scale = 1;
  node.style.fontSize = `${size}px`;
  for (let i = 0; i < STEPS && scale > least; i++) {
    const { text, box } = textAndBox(node);
    if (box <= 0 || text <= box + ROUNDING) break;
    scale = Math.max(least, scale * (box / text) * 0.995);
    node.style.fontSize = `${size * scale}px`;
  }
  node.style.fontSize = before;
  return scale;
}

/** The least share a text shrinks to: the caller's `minimumFontScale` (1 keeps its size), else half, as a UILabel without one. */
export function fitFloor(minimumFontScale) {
  return minimumFontScale > 0 && minimumFontScale <= 1 ? minimumFontScale : 0.5;
}

/**
 * Calls `fit` again whenever the text's box or its parent's changes size: the box's width follows the window and its neighbours,
 * and a parent of the same size can narrow the text beside a neighbour that grew. Returns the stop.
 */
export function watchFit(element, fit, Observer = globalThis.ResizeObserver) {
  if (typeof Observer !== "function") return () => undefined;
  const observer = new Observer(fit);
  observer.observe(element);
  if (element.parentElement) observer.observe(element.parentElement);
  return () => observer.disconnect();
}

/** A react-native-web `Text` of one line that shrinks to fit (`style` already flat and at its Dynamic Type size). */
export const FitText = React.forwardRef(function FitText({ style, minimumFontScale, ...props }, ref) {
  const node = React.useRef(null);
  const [scale, setScale] = React.useState(1);
  const size = typeof style?.fontSize === "number" ? style.fontSize : null;
  const least = fitFloor(minimumFontScale);
  const setRef = React.useCallback(
    (element) => {
      node.current = element;
      if (typeof ref === "function") ref(element);
      else if (ref) ref.current = element;
    },
    [ref],
  );
  React.useLayoutEffect(() => {
    const element = node.current;
    if (!element || size === null) return undefined;
    const fit = () => setScale(fitScale(element, size, least));
    // Measured again for a new face too (a chosen label in 600): it changes the width as a new size does.
    fit();
    return watchFit(element, fit);
  }, [size, least, props.children, style?.fontWeight, style?.fontFamily, style?.letterSpacing]);
  const fitted = size !== null && scale < 1 ? { ...style, fontSize: size * scale } : style;
  return React.createElement(WebText, { ...props, numberOfLines: 1, style: fitted, ref: setRef });
});
