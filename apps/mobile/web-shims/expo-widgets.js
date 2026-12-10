/**
 * Web harness only (metro.config.mjs): expo-widgets has no web side, and its stub forgets the layouts it is given. This stand-in
 * keeps each widget's layout, the source the "widget" Babel plugin made of its layout function, so the debug route can draw it
 * (`src/debug/WidgetCanvas.web.tsx`). Nothing is stored or reloaded: there is no App Group on web.
 */
const layouts = new Map();

export function createWidget(name, layout) {
  layouts.set(name, layout);
  return {
    reload() {},
    updateTimeline() {},
    updateSnapshot() {},
    getTimeline: async () => [],
    setConfigurationParameterEnum() {},
  };
}

/** The layout source `createWidget` was given for `name`, or null. */
export function widgetLayout(name) {
  return layouts.get(name) ?? null;
}
