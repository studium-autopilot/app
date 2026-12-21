/**
 * The shot server's warm pages (`shot-server.mjs`): the app already loaded on Heute with the demo's first refresh done, kept
 * ready per kind of page, so a shot only opens its route (`shot-route.mjs`, about 1 s) instead of loading the app (2–4 s).
 *
 * - **Kind:** everything that decides how the app loads but the route: the page options as `saDemo…` query, the viewport, the
 *   text size, dark, the clock. A kind is warmed the first time a shot asks for it, then kept `depth` pages deep.
 * - **One shot per page:** a page taken is never handed out again (the shot may tap, type, tick), so every shot starts from a
 *   fresh app, as a cold load does; a replacement warms behind it.
 * - **Clock:** a page with --time started its clock at the run's instant; taken later, its clock is set back to that instant plus
 *   the time its load took, where a cold load's clock would be.
 * - **Memory:** at most 6 warm pages (about 200 MB each); the kinds used longest ago give theirs up first.
 * - **Fresh:** a new export (`version()` changed) closes every warm page and warms each kind again; a page older than 5 minutes
 *   is replaced (its "Aktualisiert" line and real clock moved on), a kind unused for 15 minutes is dropped.
 */
import { openPage, pageQuery } from "./web-page.mjs";

const MAX_AGE = 5 * 60_000;
const UNUSED = 15 * 60_000;
/** Warm pages in all: each holds about 200 MB, and the PC is shared. Past it, the least recently used kinds give theirs up. */
const MAX_WARM = 6;
/** Pages loading at once: more slows every load on the PC (journeys found 4 the limit). */
const OPENING = 3;

/** The key of the kind of page a shot needs: its page options with the route set to Heute. */
export const kindOf = (settings, viewport, scale) =>
  JSON.stringify([viewport, scale, settings.dark, settings.clock, String(pageQuery({ ...settings, route: "/" }, scale))]);

/**
 * A pool over `browser` serving the app at `base`. `version()` names the app's current build (the export's time); `depth`
 * pages are kept warm per kind. Returns `{ take, warm, close, stats }`.
 */
export function createPool({ browser, base, version, depth = 1, log = () => {} }) {
  const kinds = new Map();
  let built = version();
  let opening = 0;
  const waiting = [];
  const slot = async () => {
    if (opening >= OPENING) await new Promise((go) => waiting.push(go));
    opening++;
  };
  const free = () => (opening--, waiting.shift()?.());

  /** A page of `kind` loading on Heute: resolves to openPage's result with when it started and got ready. */
  const load = (kind) => {
    const entry = { promise: null, closed: false };
    entry.promise = (async () => {
      await slot();
      const openedAt = Date.now();
      try {
        const opened = await openPage(browser, { ...kind.settings, route: "/" }, { base, viewport: kind.viewport, scale: kind.scale, errorsPath: null, log: () => {} });
        return { ...opened, openedAt, readyAt: Date.now(), built };
      } finally {
        free();
      }
    })();
    entry.promise.catch((error) => log(`warming ${kind.viewport} failed: ${error.message}`));
    return entry;
  };
  const discard = (entry) => {
    entry.closed = true;
    void entry.promise.then((opened) => opened.close(null)).catch(() => {});
  };
  const refill = (kind) => {
    while (kind.warm.length < depth) kind.warm.push(load(kind));
    const others = [...kinds.values()].filter((other) => other !== kind && other.warm.length > 0).sort((a, b) => a.used - b.used);
    let total = [...kinds.values()].reduce((sum, each) => sum + each.warm.length, 0);
    for (const other of others) {
      if (total <= MAX_WARM) break;
      total -= other.warm.length;
      other.warm.splice(0).forEach(discard);
    }
  };
  const kindFor = (settings, viewport, scale) => {
    const key = kindOf(settings, viewport, scale);
    if (!kinds.has(key)) kinds.set(key, { key, settings: { ...settings, route: "/" }, viewport, scale, warm: [], used: Date.now() });
    return kinds.get(key);
  };
  /** Closes every warm page when the build changed, and warms each kind again. */
  const checkBuild = () => {
    const now = version();
    if (now === built) return;
    built = now;
    log(`new build: warming ${kinds.size} kinds again`);
    for (const kind of kinds.values()) {
      kind.warm.splice(0).forEach(discard);
      refill(kind);
    }
  };

  const sweep = setInterval(() => {
    checkBuild();
    for (const kind of kinds.values()) {
      if (Date.now() - kind.used > UNUSED) {
        kind.warm.splice(0).forEach(discard);
        kinds.delete(kind.key);
        continue;
      }
      for (const entry of [...kind.warm]) {
        void entry.promise
          .then((opened) => !opened.ready || Date.now() - opened.readyAt > MAX_AGE, () => true)
          .then((stale) => {
            const at = kind.warm.indexOf(entry);
            if (!stale || at < 0) return;
            discard(entry);
            kind.warm[at] = load(kind);
          });
      }
    }
  }, 30_000);
  sweep.unref();

  return {
    /** Starts warming a kind ahead of its first shot. */
    warm(settings, viewport, scale) {
      refill(kindFor(settings, viewport, scale));
    },
    /**
     * A page of the kind `settings` need, on Heute, used by no shot before: a warm one when there is one, else one loaded now
     * (`warm`: it was ready before it was asked for). Its clock set as a cold load's would be. A replacement starts warming.
     */
    async take(settings, viewport, scale) {
      checkBuild();
      const kind = kindFor(settings, viewport, scale);
      const takenAt = Date.now();
      kind.used = takenAt;
      const entry = kind.warm.shift() ?? load(kind);
      refill(kind);
      let opened = await entry.promise.catch(() => null);
      if (!opened?.ready || opened.built !== built || Date.now() - opened.readyAt > MAX_AGE) {
        if (opened) void opened.close(null);
        opened = await load(kind).promise;
      }
      if (opened.start !== null) await opened.page.clock.setSystemTime(opened.start + (opened.readyAt - opened.openedAt));
      return { ...opened, warm: opened.readyAt <= takenAt };
    },
    /** Looks for a new build now instead of at the next shot or sweep. */
    refresh: checkBuild,
    stats: () => ({ kinds: kinds.size, warm: [...kinds.values()].reduce((sum, kind) => sum + kind.warm.length, 0), opening }),
    close() {
      clearInterval(sweep);
      for (const kind of kinds.values()) kind.warm.splice(0).forEach(discard);
    },
  };
}
