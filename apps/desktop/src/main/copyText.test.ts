import { describe, expect, it } from "vitest";
import { copyText } from "./copyText";

describe("copying to Windows' clipboard", () => {
  it("fails while another program holds the clipboard, and what was there stays", () => {
    let held = "vorher";
    const locked = { writeText: () => undefined, readText: () => held };
    expect(() => copyText(locked, "Soll\tHaben")).toThrow(/clipboard/);
    const open = { writeText: (text: string) => void (held = text.replace(/\n/g, "\r\n")), readText: () => held };
    expect(() => copyText(open, "Soll\tHaben\nAktiva\tPassiva")).not.toThrow();
    expect(held).toBe("Soll\tHaben\r\nAktiva\tPassiva");
  });
});
