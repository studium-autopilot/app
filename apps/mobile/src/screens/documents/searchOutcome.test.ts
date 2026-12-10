import { describe, expect, it } from "vitest";
import type { DocumentSearch } from "../../state/documents";
import { searchNotice, settleSearch } from "./searchOutcome";

const found: DocumentSearch = { kind: "ok", hits: [], more: 0, complete: true, corrected: [], unindexed: 0 };

describe("document search outcome", () => {
  it("turns a search that threw into the failure, said as the page's empty state with or without modules above", async () => {
    const failed = await settleSearch(Promise.reject(new Error("index locked")), "Makro");
    expect(failed).toEqual({ kind: "failed" });
    if (failed.kind === "ok") throw new Error("expected no result");
    const text = "Die Suche hat nicht geklappt. Versuch es noch einmal.";
    expect(searchNotice(failed, false)).toEqual({ text, quiet: false });
    expect(searchNotice(failed, true)).toEqual({ text, quiet: false });
  });

  it("keeps a search that worked with the text as typed", async () => {
    await expect(settleSearch(Promise.resolve(found), "Makro ")).resolves.toEqual({ ...found, typed: "Makro " });
    await expect(settleSearch(Promise.resolve({ kind: "too-short" }), "xq")).resolves.toEqual({ kind: "too-short", typed: "xq" });
  });

  it("asks for 3 letters, quietly about the documents when modules were found", () => {
    expect(searchNotice({ kind: "too-short", typed: "xq" }, false)).toEqual({ text: "Mindestens 3 Buchstaben.", quiet: false });
    expect(searchNotice({ kind: "too-short", typed: "B1" }, true)).toEqual({ text: "Unterlagen ab 3 Buchstaben.", quiet: true });
  });
});
