import { textOf, type UiNode } from "./renderUi";

/**
 * The text of each block `Screen` can keep in its place, "" for one without any: what lies directly in the scroll view. React
 * Native's `ScrollView` turns off view flattening for its children as soon as it holds a position (`collapsableChildren`), so a
 * view around several rows is one block, even one that draws nothing.
 */
export const blockTexts = (scroll: UiNode): string[] => scroll.children.map(textOf);
