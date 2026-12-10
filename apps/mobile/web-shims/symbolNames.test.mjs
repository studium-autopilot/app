import { describe, expect, it } from "vitest";
import { parse, symbolNames } from "./symbolNames.mjs";

describe("symbolNames", () => {
  it("reads a name each way the app passes one", () => {
    const helpers = parse(
      "kinds.ts",
      `
      type Kind = "tablecells" | "photo";
      const KINDS = new Map<string, Kind>([["xls", "tablecells"]]);
      export function fileSymbol(ext: string): "doc.text" | "doc" { return ext === "pdf" ? "doc.text" : "doc"; }
      export const kindSymbol = (type: string): Kind => KINDS.get(type) ?? "photo";
      export function anySymbol(e: Entry): ReturnType<typeof fileSymbol> | "folder" { return e.file ? fileSymbol(e.ext) : "folder"; }`,
    );
    const screen = parse(
      "Screen.tsx",
      `
      import type { SFSymbol } from "expo-symbols";
      type Props = { icon?: SFSymbol; label: string };
      const TABLE: Readonly<Record<string, SFSymbol>> = { a: "printer", b: "wifi" };
      const LIST = [{ id: "x", symbol: "house" }] as const satisfies readonly { id: string; symbol: SFSymbol }[];
      const pick = (id: string): SFSymbol => (id === "iPad" ? "ipad" : TABLE[id] ?? "safari");
      function Quiet({ quiet = "clock" }: { quiet?: SFSymbol }) { return <Image systemName={quiet} />; }
      useSymbol("tram", true);
      function useSymbol(name: SFSymbol, on: boolean) { return { name, on }; }
      const one = "lock.fill" as SFSymbol;
      const KIND = { a: "tag" } as const;
      const mark = done ? "flag" : KIND[kind];
      export const View = () => (
        <>
          <Icon name={done ? "checkmark" : "circle"} />
          <Image systemName="chevron.up.chevron.down" />
          <Button icon="plus" label="Hinzufügen" />
          <Row symbol={{ name: "person.3" }} />
          <Pill symbol={mark} label="Frist" />
          <Icon name={kindSymbol(type)} />
          <Icon name={anySymbol(entry)} />
          <Field name="Mira" />
        </>
      );`,
    );
    expect([...symbolNames([helpers, screen]).keys()].sort()).toEqual(
      [
        ...["checkmark", "chevron.up.chevron.down", "circle", "clock", "doc", "doc.text", "flag", "folder", "house", "ipad", "lock.fill"],
        ...["person.3", "photo", "plus", "printer", "safari", "tablecells", "tag", "tram", "wifi"],
      ].sort(),
    );
  });

  it("reads a symbol's type under another name, a prop's type looked up by name, and a constant from another file", () => {
    const glyphs = parse(
      "glyphs.ts",
      `
      import type { SFSymbol as Sym } from "expo-symbols";
      export type Glyph = Sym;
      export type Mark = Glyph;
      export interface BadgeProps { mark: Mark; label: string }
      export const SHARE = "square.and.arrow.up";
      export const UNUSED = "key";`,
    );
    const screen = parse(
      "Screen.tsx",
      `
      import type { SymbolViewProps } from "expo-symbols";
      import { SHARE as Share } from "./glyphs";
      import type { BadgeProps, Glyph } from "./glyphs";
      type Lead = { lead: Glyph };
      const back: SymbolViewProps["name"] = "chevron.left";
      const spin = "arrow.clockwise" as Glyph;
      function Badge({ dot }: { dot: BadgeProps["mark"] }) { return null; }
      export const View = () => (
        <>
          <Row lead="bell" />
          <Badge dot="moon" />
          <Icon name={Share} />
          <Field label="key" />
        </>
      );`,
    );
    expect([...symbolNames([glyphs, screen]).keys()].sort()).toEqual(["arrow.clockwise", "bell", "chevron.left", "moon", "square.and.arrow.up"]);
  });
});
