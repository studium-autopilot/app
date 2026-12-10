import { describe, expect, it } from "vitest";
import { CHECK_KINDS, checkOf, failure, holds, namesOf, normalise, runCheck } from "./web-expect.mjs";

describe("normalising the page's text", () => {
  it("drops soft hyphens and word joiners, reads no-break spaces as spaces", () => {
    expect(normalise("Jahres\u00adabschluss")).toBe("Jahresabschluss");
    expect(normalise("10:00\u2060–\u206012:00")).toBe("10:00–12:00");
    expect(normalise("3\u00a0Termine")).toBe("3 Termine");
  });

  it("reads any run of white space, a line break too, as one space", () => {
    expect(normalise("  Antwort\n\nzeigen\t ")).toBe("Antwort zeigen");
  });
});

describe("a check", () => {
  it("reads the text or the accessibility tree, wants its needle there or gone", () => {
    expect(checkOf("expect", "Gut")).toEqual({ source: "text", present: true, needle: "Gut" });
    expect(checkOf("expect-not", "Gut")).toEqual({ source: "text", present: false, needle: "Gut" });
    expect(checkOf("expect-aria", 'button "Heute" [pressed]')).toEqual({ source: "aria", present: true, needle: 'button "Heute" [pressed]' });
    expect(checkOf("expect-aria-not", "[checked]")).toMatchObject({ source: "aria", present: false });
    expect(CHECK_KINDS).toEqual(["expect", "expect-not", "expect-aria", "expect-aria-not"]);
  });

  it("refuses an empty needle, which every page holds, and a kind it doesn't know", () => {
    expect(checkOf("expect", " \u00ad ")).toBeNull();
    expect(checkOf("tap", "Gut")).toBeNull();
  });

  it("matches a plain needle against a text drawn with soft hyphens, joiners and no-break spaces", () => {
    const drawn = "B180 Jahres\u00adabschluss\nMo\u00a016.\u00a0Nov · 10:15\u2060–\u206011:45";
    expect(holds(checkOf("expect", "Jahresabschluss"), drawn)).toBe(true);
    expect(holds(checkOf("expect", "Mo 16. Nov · 10:15–11:45"), drawn)).toBe(true);
    expect(holds(checkOf("expect-not", "Jahresabschluss"), drawn)).toBe(false);
  });

  it("is case-sensitive, unlike --tap", () => {
    expect(holds(checkOf("expect", "gut"), "Gut")).toBe(false);
  });

  it("holds when one of the texts it read has the needle, never across two of them", () => {
    expect(holds(checkOf("expect", "Rückgängig"), ["1 / 16 S100", "Schließen", "Rückgängig"])).toBe(true);
    expect(holds(checkOf("expect", "Schließen Rückgängig"), ["Schließen", "Rückgängig"])).toBe(false);
    expect(holds(checkOf("expect-not", "Rückgängig"), ["1 / 16 S100", "Rückgängig"])).toBe(false);
  });

  it("says what it missed, where it looked and for how long", () => {
    expect(failure(checkOf("expect", "Gibt es nicht"), 10, { length: 812, dialog: null })).toBe(
      "\"Gibt es nicht\" not found in the page's visible text and accessible names, with `.txt`'s `# …` lines (what `.txt` and `.aria.txt`'s names hold, normalised), 812 characters after 10 s",
    );
    expect(failure(checkOf("expect-aria-not", "[checked]"), 10, { length: 40, dialog: "Löschen?" })).toBe(
      "\"[checked]\" still in the accessibility tree (what `.aria.txt` holds, normalised), 40 characters, a dialog open: \"Löschen?\" after 10 s",
    );
  });
});

describe("the accessible names", () => {
  it("are the quoted names of an accessibility snapshot, an icon button's too", () => {
    const aria = [
      '- button "Schließen"',
      "- text: 1 / 16 S100 · Mathematische Methoden – Grundlagen",
      '- button "Rückgängig" [disabled]',
      "- 'slider \"Fällig: 9 Tage: 11 Karten\"'",
      '- button "Antwort zeigen": Kettenregel',
      '  - option "Mensa \\"Morgenstelle\\"" [selected]',
      '- heading "Karteikarten" [level=1]',
    ].join("\n");
    expect(namesOf(aria)).toEqual(["Schließen", "Rückgängig", "Fällig: 9 Tage: 11 Karten", "Antwort zeigen", 'Mensa "Morgenstelle"', "Karteikarten"]);
  });
});

/**
 * A page whose text, snapshot and handed lines (`handed`, as `globalThis.__saHarnessLog` holds them) are `states[i]` on its i-th
 * read (the last one after); `waitForTimeout` returns at once.
 */
function fakePage(states) {
  let reads = 0;
  const now = () => states[Math.min(reads, states.length - 1)];
  return {
    reads: () => reads,
    // The snapshot is read first, then the text: a read ends with the text.
    locator: () => ({ ariaSnapshot: async () => now().aria ?? "" }),
    evaluate: async (fn, arg) => (arg === undefined ? [now().text ?? "", now().handed ?? []] : null),
    waitForTimeout: async () => void reads++,
  };
}

const dialogs = "[role=dialog]";

describe("running a check", () => {
  it("passes once the text shows, reading again until then", async () => {
    const page = fakePage([{ text: "Antwort zeigen" }, { text: "Antwort zeigen" }, { text: "Nochmal Schwer Gut Einfach" }]);
    await runCheck(page, { kind: "expect", value: "Gut" }, { timeout: 10_000, dialogs });
    expect(page.reads()).toBe(2);
  });

  it("finds an icon button by its name, which the text lacks", async () => {
    const page = fakePage([{ text: "1 / 16", aria: '- button "Rückgängig"' }]);
    await runCheck(page, { kind: "expect", value: "Rückgängig" }, { timeout: 0, dialogs });
  });

  it("passes --expect-not once the text has gone", async () => {
    const page = fakePage([{ text: "Rückgängig" }, { text: "Karte 2 von 5" }]);
    await runCheck(page, { kind: "expect-not", value: "Rückgängig" }, { timeout: 10_000, dialogs });
    expect(page.reads()).toBe(1);
  });

  it("fails naming the text when the time is up", async () => {
    const page = fakePage([{ text: "Gut" }]);
    await expect(runCheck(page, { kind: "expect", value: "Gibt es nicht" }, { timeout: 0, dialogs })).rejects.toThrow(
      /"Gibt es nicht" not found in the page's visible text and accessible names/,
    );
  });

  it("reads the whole accessibility tree, states too, for --expect-aria", async () => {
    const page = fakePage([{ text: "Rückgängig", aria: '- button "Rückgängig" [disabled]' }]);
    await runCheck(page, { kind: "expect-aria", value: 'button "Rückgängig" [disabled]' }, { timeout: 0, dialogs });
    await expect(runCheck(page, { kind: "expect-aria-not", value: "[disabled]" }, { timeout: 0, dialogs })).rejects.toThrow(/still in the accessibility tree/);
  });

  it("sees what the app handed to the system as `.txt` writes it, and fails on another address", async () => {
    const page = fakePage([{ text: "Kontakte", handed: ["opened: https://uni-tuebingen.de/a", "copied: K7QM-4XPA-01"] }]);
    await runCheck(page, { kind: "expect", value: "# opened: https://uni-tuebingen.de/a" }, { timeout: 0, dialogs });
    await runCheck(page, { kind: "expect", value: "# copied: K7QM" }, { timeout: 0, dialogs });
    await expect(runCheck(page, { kind: "expect", value: "# opened: https://uni-tuebingen.de/b" }, { timeout: 0, dialogs })).rejects.toThrow(/not found/);
    await expect(runCheck(page, { kind: "expect-not", value: "# opened: https://uni" }, { timeout: 0, dialogs })).rejects.toThrow(/still in/);
  });
});
