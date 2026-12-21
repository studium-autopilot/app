/**
 * Text fit, in the page (`web-shot.mjs --fit`): walks every visible text of the current layout and returns what doesn't fit, as
 * `{ kind, text, word }` (and `marked` for a broken word):
 *   cut       a text clipped by its own box: a line limit (`numberOfLines`, react-native-web's line clamp) or `text-overflow`;
 *   overflow  a text sticking out of a clipping parent, or past the window's edge where nothing scrolls;
 *   broken    a word whose letters lie on two lines where the browser had no break of its own: an emergency break
 *             (`overflow-wrap: break-word`, react-native-web's default for every Text). A break the text allows is no failure:
 *             at a space, a soft hyphen (docs/design.md › Line breaks: the app hyphenates words of 12 letters and more so, and
 *             shows the hyphen), a hyphen or dash not held by a word joiner (U+2060), a zero-width space (a host breaking before
 *             its dot), or any other place Chromium's line breaker allows. The probe asks the browser for those places: the word
 *             set alone in a box of no width breaks at each of them. Also no failure: a break where one inline part of a text
 *             ends and the next begins, a title and the pill after it ("Finanzbuchhaltung" over "überfällig"). A break at a
 *             no-break space is one: the app keeps those words together ("Hörsaal 21", "B180 Jahresabschluss", a meta line's part).
 * `marked` is the broken word with "|" at the break ("Ostermonta|g"); for cut and overflow `word` is the first word not shown
 * whole. Texts are normalised: no soft hyphens, joiners or zero-width spaces, no-break spaces as spaces.
 *
 * The helpers are plain functions without outside references: `PROBE_SOURCE` is their source, evaluated in the page, and the
 * tests call them in Node (`fit-probe.test.mjs`).
 */

/** Spaces the browser breaks at: every white space but the no-break ones (U+00A0, U+202F, U+2007), and the zero-width space. */
export function wordSpans(text) {
  const spans = [];
  let start = -1;
  for (let i = 0; i <= text.length; i++) {
    const breakable =
      i === text.length || /[\t\n\r \u1680\u2000-\u2006\u2008-\u200b\u2028\u2029\u205f\u3000]/.test(text[i]);
    if (!breakable && start < 0) start = i;
    else if (breakable && start >= 0) {
      spans.push({ start, end: i });
      start = -1;
    }
  }
  return spans;
}

/** A text as a reader sees it: without soft hyphens, joiners and zero-width spaces, no-break spaces as spaces, one space between words. */
export function plain(text) {
  return text
    .replace(/[\u00ad\u2060\u200b\ufeff]/g, "")
    .replace(/[\u00a0\u202f\u2007]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Line numbers for boxes in reading order (`null` for a character without a box): a box starts a new line unless it overlaps
 * the line it would join by at least half of the lower of the two heights.
 */
export function lineNumbers(boxes) {
  const lines = [];
  return boxes.map((box) => {
    if (!box || box.bottom - box.top <= 0) return null;
    const found = lines.findIndex(
      (line) =>
        Math.min(line.bottom, box.bottom) - Math.max(line.top, box.top) >=
        Math.min(line.bottom - line.top, box.bottom - box.top) / 2,
    );
    if (found >= 0) return found;
    lines.push({ top: box.top, bottom: box.bottom });
    return lines.length - 1;
  });
}

/** Where a new line starts inside a word: the indexes whose character lies on another line than the last character with a box. */
export function lineStarts(lines) {
  const starts = [];
  let previous = null;
  lines.forEach((line, index) => {
    if (line === null) return;
    if (previous !== null && line !== previous) starts.push(index);
    previous = line;
  });
  return starts;
}

/** The breaks inside a word that the browser had no place for: `starts` from its layout, `allowed` from the box of no width. */
export function emergencyBreaks(starts, allowed) {
  const free = new Set(allowed);
  return starts.filter((index) => !free.has(index));
}

/** The word with "|" at each emergency break, normalised. */
export function markedWord(word, breaks) {
  let marked = "";
  for (let i = 0; i < word.length; i++) marked += (breaks.includes(i) ? "|" : "") + word[i];
  return plain(marked);
}

/**
 * The first clip a box sticks out of, or null: sideways by more than 1 px, up or down by more than a third of the box's height
 * (a line's box is its font's height, which a tight line height lets reach a little past its row without hiding anything).
 */
export function exceeded(box, clips) {
  const slackY = (box.bottom - box.top) / 3;
  return (
    clips.find(
      (clip) =>
        (clip.x && (box.left < clip.left - 1 || box.right > clip.right + 1)) ||
        (clip.y && (box.top < clip.top - slackY || box.bottom > clip.bottom + slackY)),
    ) ?? null
  );
}

/** Runs in the page: every visible text of the current layout, checked. */
export function probeLayout() {
  const { document } = globalThis;
  const view = { left: 0, top: 0, right: globalThis.innerWidth, bottom: globalThis.innerHeight };
  const styleOf = new Map();
  const style = (element) => {
    if (!styleOf.has(element)) styleOf.set(element, globalThis.getComputedStyle(element));
    return styleOf.get(element);
  };
  const rootOf = (element) => {
    let at = element;
    while (at.parentElement && ["inline", "contents"].includes(style(at).display)) at = at.parentElement;
    return at;
  };
  const skipped = (element) =>
    element.closest("svg, script, style, noscript, textarea, input, select, template") !== null ||
    /Material/.test(style(element).fontFamily);

  // The texts by their root (the nearest element that isn't inline): its characters with their node and offset.
  const roots = new Map();
  const walker = document.createTreeWalker(document.body, globalThis.NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || node.data.trim() === "" || skipped(parent)) continue;
    const root = rootOf(parent);
    if (!roots.has(root)) roots.set(root, []);
    roots.get(root).push(node);
  }

  /** What may hide a root's text: each clipping ancestor, from the root out, up to a scroll view per direction, then the window. */
  const clipsOf = (root) => {
    const clips = [];
    let x = true;
    let y = true;
    for (let at = root; at && at !== document.documentElement && (x || y); at = at.parentElement) {
      const s = style(at);
      const box = at.getBoundingClientRect();
      const left = box.left + at.clientLeft;
      const top = box.top + at.clientTop;
      const clip = {
        element: at,
        left,
        top,
        right: left + at.clientWidth,
        bottom: top + at.clientHeight,
        x: false,
        y: false,
      };
      if (x && ["hidden", "clip"].includes(s.overflowX)) clip.x = true;
      if (y && ["hidden", "clip"].includes(s.overflowY)) clip.y = true;
      if (clip.x || clip.y) clips.push(clip);
      if (["auto", "scroll"].includes(s.overflowX)) x = false;
      if (["auto", "scroll"].includes(s.overflowY)) y = false;
      if (s.position === "fixed") break;
    }
    const scrolls =
      document.scrollingElement && document.scrollingElement.scrollHeight > document.scrollingElement.clientHeight + 1;
    if (x || (y && !scrolls)) clips.push({ element: null, ...view, x, y: y && !scrolls });
    return clips;
  };
  /** A root none of whose box shows inside its ancestors' clips is off screen or folded away, not cut. */
  const shown = (root, clips) => {
    const box = root.getBoundingClientRect();
    if (box.width < 0.5 || box.height < 0.5) return false;
    return clips
      .filter((clip) => clip.element !== root)
      .every(
        (clip) =>
          (!clip.x || Math.min(box.right, clip.right) - Math.max(box.left, clip.left) > 0.5) &&
          (!clip.y || Math.min(box.bottom, clip.bottom) - Math.max(box.top, clip.top) > 0.5),
      );
  };

  /** Where Chromium may break the word on its own: the indexes that start a line when it stands in a box of no width. */
  const measurer = document.createElement("div");
  measurer.style.cssText =
    "position:absolute;left:0;top:0;width:0;visibility:hidden;white-space:normal;overflow-wrap:normal;word-break:normal;hyphens:manual;line-break:auto;";
  document.body.append(measurer);
  const allowedBreaks = (word, element) => {
    const s = style(element);
    measurer.style.font = s.font;
    measurer.style.letterSpacing = s.letterSpacing;
    measurer.lang = element.closest("[lang]")?.lang ?? "";
    measurer.textContent = word;
    const text = measurer.firstChild;
    const range = document.createRange();
    const boxes = Array.from({ length: word.length }, (_, i) => {
      range.setStart(text, i);
      range.setEnd(text, i + 1);
      return range.getClientRects()[0] ?? null;
    });
    return lineStarts(lineNumbers(boxes));
  };

  const failures = [];
  const range = document.createRange();
  for (const [root, nodes] of roots) {
    if (!root.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const clips = clipsOf(root);
    if (!shown(root, clips)) continue;
    let text = "";
    const at = [];
    for (const node of nodes) {
      for (let i = 0; i < node.data.length; i++) at.push([node, i]);
      text += node.data;
    }
    const boxesOf = (start, end) => {
      range.setStart(at[start][0], at[start][1]);
      range.setEnd(at[end - 1][0], at[end - 1][1] + 1);
      return [...range.getClientRects()].filter((box) => box.width > 0 || box.height > 0);
    };
    const whole = boxesOf(0, text.length);
    const lines = new Set(lineNumbers(whole));
    if (lines.size <= 1 && whole.every((box) => !exceeded(box, clips))) continue;
    const said = plain(text);
    const found = new Set();
    for (const { start, end } of wordSpans(text)) {
      const word = text.slice(start, end);
      if (plain(word) === "") continue;
      const boxes = boxesOf(start, end);
      const clip = boxes.map((box) => exceeded(box, clips)).find(Boolean);
      const kind = clip ? (clip.element === root ? "cut" : "overflow") : null;
      if (kind && !found.has(kind)) {
        found.add(kind);
        failures.push({ kind, text: said, word: plain(word) });
      }
      if (new Set(lineNumbers(boxes)).size <= 1) continue;
      const starts = lineStarts(
        lineNumbers(Array.from({ length: word.length }, (_, i) => boxesOf(start + i, start + i + 1)[0] ?? null)),
      );
      const parts = Array.from({ length: word.length }, (_, i) => i).filter(
        (i) => i > 0 && at[start + i][0] !== at[start + i - 1][0],
      );
      const breaks = emergencyBreaks(starts, [...allowedBreaks(word, at[start][0].parentElement), ...parts]);
      if (breaks.length > 0)
        failures.push({ kind: "broken", text: said, word: plain(word), marked: markedWord(word, breaks) });
    }
  }
  measurer.remove();
  return failures;
}

/** Runs in the page: resolves once the layout has had four frames without a change, or after `limit` ms. */
export function settleLayout(limit) {
  const { document } = globalThis;
  return new Promise((resolve) => {
    const began = Date.now();
    let quiet = -2;
    const watch = new globalThis.MutationObserver(() => {
      quiet = 0;
    });
    watch.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    const frame = () => {
      quiet += 1;
      if (quiet >= 4 || Date.now() - began > limit) {
        watch.disconnect();
        resolve(Date.now() - began);
      } else globalThis.requestAnimationFrame(frame);
    };
    globalThis.requestAnimationFrame(frame);
  });
}

const HELPERS = [wordSpans, plain, lineNumbers, lineStarts, emergencyBreaks, markedWord, exceeded];

/** The probe as a script for `page.evaluate`: the helpers, then the probe's call. */
export const PROBE_SOURCE = `(() => { ${HELPERS.map(String).join("\n")}\nreturn (${probeLayout})(); })()`;
