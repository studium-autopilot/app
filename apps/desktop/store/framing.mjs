/**
 * A screenshot's framing, in the page (`shoot.mjs`), beside the text-fit probe: the probe proves each text fits its own box, this
 * proves nothing else hides it. Returns what is wrong, as `{ kind, text, control? | shown?, of? }`:
 *   covered  a text or an icon under a floating control: one that stays put while the page scrolls under it ("Aktualisieren", ≡,
 *            any other button or link positioned absolutely or fixed outside every scroll view), which the fit probe can't see;
 *   edge     a line of text cut by the window's edge or a scroll view's: `shown` of its `of` px show, the rest doesn't. A line an
 *            `overflow: hidden` box cuts inside the window is not looked for (Heute's deadline card shows one at 13 of 18 px).
 *
 * The helpers are plain functions without outside references: `FRAMING_SOURCE` is their source, evaluated in the page, and the
 * tests call them in Node and run `framingLayout` on fixture pages in Chromium, as `shoot.mjs` does (`framing.test.mjs`).
 */

/** The part two boxes share, or null when they share less than `slack` px either way (anti-aliased edges touch). */
export function intersection(a, b, slack = 1) {
  const left = Math.max(a.left, b.left);
  const right = Math.min(a.right, b.right);
  const top = Math.max(a.top, b.top);
  const bottom = Math.min(a.bottom, b.bottom);
  return right - left > slack && bottom - top > slack ? { left, top, right, bottom } : null;
}

/** True when a line's box shows only in part inside `clip`: more than `slack` px of it lie outside, and some of it inside. */
export function partlyShown(box, clip, slack = 1) {
  if (!intersection(box, clip, 0)) return false;
  return (
    box.top < clip.top - slack ||
    box.bottom > clip.bottom + slack ||
    box.left < clip.left - slack ||
    box.right > clip.right + slack
  );
}

/** Runs in the page: what covers or cuts a text of the current layout. */
export function framingLayout() {
  const { document } = globalThis;
  const view = { left: 0, top: 0, right: globalThis.innerWidth, bottom: globalThis.innerHeight };
  const styleOf = new Map();
  const style = (element) => {
    if (!styleOf.has(element)) styleOf.set(element, globalThis.getComputedStyle(element));
    return styleOf.get(element);
  };
  const scrollView = (element) =>
    ["auto", "scroll"].includes(style(element).overflowY) || ["auto", "scroll"].includes(style(element).overflowX);
  const ancestors = (element) => {
    const all = [];
    for (let at = element; at && at !== document.documentElement; at = at.parentElement) all.push(at);
    return all;
  };
  const visible = (element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  /** The visible part of a box: inside the window and every ancestor that clips it. */
  const clipped = (box, element) => {
    let shown = intersection(box, view, 0);
    for (const at of ancestors(element.parentElement)) {
      if (!shown) return null;
      const s = style(at);
      if (["visible"].includes(s.overflowX) && ["visible"].includes(s.overflowY)) continue;
      const r = at.getBoundingClientRect();
      shown = intersection(
        shown,
        {
          left: r.left + at.clientLeft,
          top: r.top + at.clientTop,
          right: r.left + at.clientLeft + at.clientWidth,
          bottom: r.top + at.clientTop + at.clientHeight,
        },
        0,
      );
    }
    return shown;
  };

  // Floating controls: a button or link that no scroll view moves, held in place by a positioned box of its own or round it. Not
  // seen: an overlay that is no control (a toast, a banner), and a fixed control inside a scroll view, which this takes to scroll
  // with the text. No control of the app's screens is either (02.12.2026); a new one of that kind needs this rule widened.
  const controls = [
    ...document.querySelectorAll("button, a[href], [role=button], [role=link], [tabindex]:not([tabindex='-1'])"),
  ].filter((element) => {
    if (!visible(element)) return false;
    const box = element.getBoundingClientRect();
    if (box.width < 1 || box.height < 1 || box.width * box.height > (view.right * view.bottom) / 4) return false;
    const chain = ancestors(element);
    return !chain.some(scrollView) && chain.some((at) => ["absolute", "fixed"].includes(style(at).position));
  });
  const nameOf = (element) =>
    (element.getAttribute("aria-label") || element.textContent || element.tagName).trim().slice(0, 40);

  // What a reader sees: each line of each text, and each icon (an svg or an image, or a glyph of an icon font).
  const content = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(document.body, globalThis.NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (
      !parent ||
      node.data.trim() === "" ||
      parent.closest("script, style, noscript, template, svg") ||
      !visible(parent)
    )
      continue;
    range.selectNodeContents(node);
    // An icon font's glyph (a private-use character) is an icon, not a line of text.
    const glyph = /^[-\s]+$/.test(node.data);
    for (const box of range.getClientRects()) {
      if (box.width >= 0.5 && box.height >= 0.5)
        content.push({ element: parent, box, text: glyph ? "<icon>" : node.data.trim().slice(0, 60), line: !glyph });
    }
  }
  for (const element of document.querySelectorAll("svg, img")) {
    if (element.parentElement?.closest("svg") || !visible(element)) continue;
    const box = element.getBoundingClientRect();
    if (box.width >= 0.5 && box.height >= 0.5)
      content.push({
        element,
        box,
        text: `<${element.tagName.toLowerCase()} ${element.getAttribute("aria-label") ?? ""}>`.replace(" >", ">"),
        line: false,
      });
  }

  const failures = [];
  for (const item of content) {
    const shown = clipped(item.box, item.element);
    if (!shown) continue;
    const over = controls.find(
      (control) =>
        !control.contains(item.element) &&
        !item.element.contains(control) &&
        intersection(shown, control.getBoundingClientRect()),
    );
    if (over) failures.push({ kind: "covered", text: item.text, control: nameOf(over) });
    else if (item.line) {
      // The edge a line meets: the window's, or that of the nearest scroll view it lies in.
      const scroller = ancestors(item.element.parentElement).find(scrollView);
      const r = scroller?.getBoundingClientRect();
      const edge = r
        ? intersection(
            view,
            {
              left: r.left + scroller.clientLeft,
              top: r.top + scroller.clientTop,
              right: r.left + scroller.clientLeft + scroller.clientWidth,
              bottom: r.top + scroller.clientTop + scroller.clientHeight,
            },
            0,
          )
        : view;
      if (edge && partlyShown(item.box, edge))
        failures.push({
          kind: "edge",
          text: item.text,
          shown: Math.round(Math.min(item.box.bottom, edge.bottom) - Math.max(item.box.top, edge.top)),
          of: Math.round(item.box.bottom - item.box.top),
        });
    }
  }
  return failures;
}

/**
 * Runs in the page: scrolls the page's own scroll view (the largest that scrolls) to `top` and returns where it came to rest, less
 * than `top` where the page ends; 0 on a page that doesn't scroll.
 */
export function scrollPage(top) {
  const { document } = globalThis;
  const views = [...document.querySelectorAll("*")].filter((element) => {
    const s = globalThis.getComputedStyle(element);
    return ["auto", "scroll"].includes(s.overflowY) && element.scrollHeight > element.clientHeight + 1;
  });
  views.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight);
  if (!views[0]) return 0;
  views[0].scrollTop = top;
  return views[0].scrollTop;
}

const HELPERS = [intersection, partlyShown];

/** The check as a script for `page.evaluate`: the helpers, then the check's call. */
export const FRAMING_SOURCE = `(() => { ${HELPERS.map(String).join("\n")}\nreturn (${framingLayout})(); })()`;
