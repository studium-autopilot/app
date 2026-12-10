import { describe, expect, it } from "vitest";
import { eventFileName, monthOfEventFile } from "@studium-autopilot/core";
import { copyFileName, monthOfCopyFile, monthOfFile } from "./copyFile";

describe("a carrier's copy's name", () => {
  it("is the month's own name with `carried-` for `learning-`, and gives its month back", () => {
    expect(copyFileName("2026-11")).toBe("carried-2026-11.jsonl");
    expect(monthOfCopyFile("carried-2026-11.jsonl")).toBe("2026-11");
    expect(monthOfFile(copyFileName("2025-01"))).toBe("2025-01");
    expect(monthOfFile(eventFileName("2025-01"))).toBe("2025-01");
  });

  it("is no own month file's name, and an own name is no copy's: the path says which one a file is", () => {
    expect(monthOfEventFile(copyFileName("2026-11"))).toBeNull();
    expect(monthOfCopyFile(eventFileName("2026-11"))).toBeNull();
  });

  it("takes nothing else", () => {
    for (const name of ["carried-2026-1.jsonl", "carried-2026-11.json", "xcarried-2026-11.jsonl", "carried-2026-11.jsonl.tmp", "state.json", "Carried-2026-11.jsonl"]) {
      expect(monthOfFile(name), name).toBeNull();
    }
  });
});
