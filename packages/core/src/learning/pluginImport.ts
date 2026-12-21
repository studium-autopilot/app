/**
 * Moving over from the Obsidian template: its deck notes (`Karteikarten/*.md`) and its review logs
 * (`System/Daten/Karteikarten/<Gerät>.jsonl`). A deck note is card text with front matter: `code` names the module (else a
 * module code in the file name does) and `pausiert: true` pauses it. A log has a header line `{"v":1,"geraet":…}`, then one
 * line per rating `{k, t, b (1–4), d (ms)}` or action `{k, t, a}` (`aus` suspend, `an` unsuspend, `neu` reset, `zur` bury).
 * Card keys are the app's card ids (`k1a2b3c`, `-r`, `-c2`); keys of cards that had no id (`?…`) can't be matched and are
 * counted. Event ids derive from content (`obs-<device>:<t·1000+n>`), so importing a grown or edited log again adds only what
 * is new.
 */
import { isModuleCode, moduleCodeInText, type ModuleCode } from "../moduleCode";
import { MAX_ANSWER_MS, type CardEvent } from "./events";
import { isRating } from "./fsrs";
import type { CardAction } from "./scheduler";

export interface PluginDeck {
  title: string;
  moduleCode: ModuleCode | null;
  paused: boolean;
  /** The card text, for `parseCardText` (which skips the front matter). */
  text: string;
}

export function readDeckFile(fileName: string, text: string): PluginDeck {
  const title = fileName
    .replace(/^.*[\\/]/, "")
    .replace(/\.md$/i, "")
    .trim();
  const front = /^---\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)\s*(?:\r?\n|$)/.exec(text)?.[1] ?? "";
  const field = (name: string) =>
    new RegExp(`^${name}:\\s*["']?([^"'\\r\\n]*?)["']?\\s*$`, "m").exec(front)?.[1]?.trim() ?? "";
  const code = field("code");
  return {
    title,
    moduleCode: isModuleCode(code) ? code : moduleCodeInText(title),
    paused: field("pausiert") === "true",
    text,
  };
}

const ACTIONS: Readonly<Record<string, CardAction>> = { aus: "suspend", an: "unsuspend", neu: "reset", zur: "bury" };

export interface PluginLogs {
  events: CardEvent[];
  /** Lines of cards without an id in the vault: their history can't be matched to a card. */
  withoutId: number;
  /** Lines that are no rating or action (damaged, or from a newer plugin). */
  unreadable: number;
}

/** Every log of a vault, one file per device; the same line in two files (a synced copy) counts once. */
export function readPluginLogs(files: readonly { name: string; text: string }[]): PluginLogs {
  const out: PluginLogs = { events: [], withoutId: 0, unreadable: 0 };
  const seen = new Set<string>();
  const sameTime = new Map<string, number>();
  for (const file of files) {
    const lines = file.text.split(/\r?\n/).filter((line) => line.trim());
    let device = file.name.replace(/^.*[\\/]/, "").replace(/\.jsonl$/i, "");
    for (const line of lines) {
      let raw: unknown;
      try {
        raw = JSON.parse(line);
      } catch {
        out.unreadable++;
        continue;
      }
      const e = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
      if (typeof e.geraet === "string" && e.k === undefined) {
        device = e.geraet;
        continue;
      }
      const cardId = typeof e.k === "string" ? e.k : "";
      const t = typeof e.t === "number" && Number.isFinite(e.t) && e.t > 0 ? Math.round(e.t) : 0;
      const action = typeof e.a === "string" ? ACTIONS[e.a] : undefined;
      if (!cardId || !t || !(isRating(e.b) || action) || cardId.length > 120) {
        out.unreadable++;
        continue;
      }
      if (cardId.startsWith("?")) {
        out.withoutId++;
        continue;
      }
      const key = `${cardId}|${t}|${isRating(e.b) ? e.b : e.a}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const id = deviceId(device);
      const n = sameTime.get(`${id}|${t}`) ?? 0;
      sameTime.set(`${id}|${t}`, n + 1);
      const header = { id: `${id}:${t * 1000 + n}`, device: id, seq: t * 1000 + n, t };
      out.events.push(
        isRating(e.b)
          ? { ...header, kind: "rate", cardId, rating: e.b, durationMs: durationOf(e.d) }
          : { ...header, kind: action as CardAction, cardId },
      );
    }
  }
  return out;
}

/** A device id the event log accepts (`[A-Za-z0-9_-]{1,64}`), marked as coming from Obsidian. */
function deviceId(name: string): string {
  return `obs-${name.replace(/[^A-Za-z0-9_-]/g, "") || "geraet"}`.slice(0, 64);
}

const durationOf = (d: unknown) =>
  typeof d === "number" && Number.isFinite(d) ? Math.min(Math.max(0, Math.round(d)), MAX_ANSWER_MS) : 0;
