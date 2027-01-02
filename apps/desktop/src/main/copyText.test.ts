import { describe, expect, it } from "vitest";
import { copyText } from "./copyText";

describe("copying to Windows' clipboard", () => {
  it("fails while another program holds the clipboard, and what was there stays", async () => {
    let held = "vorher";
    const locked = { writeText: async () => undefined, readText: async () => held };
    await expect(copyText(locked, "Soll\tHaben")).rejects.toThrow(/clipboard/);
    const open = {
      writeText: async (text: string) => void (held = text.replace(/\n/g, "\r\n")),
      readText: async () => held,
    };
    await copyText(open, "Soll\tHaben\nAktiva\tPassiva");
    expect(held).toBe("Soll\tHaben\r\nAktiva\tPassiva");
  });
});
