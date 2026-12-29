/** The ≡ list's parts' heights as drawn, for one layout (its width and text size). */
export interface DrawnHeights {
  layout: string;
  heights: Readonly<Record<string, number>>;
}

/**
 * `was` with the heights a frame's parts reported (`reports`, part id → height) in `layout`: a new layout starts afresh, and a
 * report of nothing (0) or of the height already known changes nothing (the sheet's list scrolled, which moves every part), so
 * the same object comes back and nothing renders again.
 */
export function withReports(
  was: DrawnHeights,
  layout: string,
  reports: Readonly<Record<string, number>>,
): DrawnHeights {
  const known = was.layout === layout ? was.heights : {};
  const news = Object.entries(reports).filter(([id, height]) => height > 0 && known[id] !== height);
  if (!news.length && was.layout === layout) return was;
  return { layout, heights: { ...known, ...Object.fromEntries(news) } };
}
