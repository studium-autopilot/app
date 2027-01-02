import { expect, it } from "vitest";
import { topicNote } from "./sourceText";

it("says that a hidden topic reminds no more, on every device that reminds", () => {
  for (const device of ["iPhone", "iPad", "Android", "PC"] as const)
    expect(topicNote(device, true)).toContain("Erinnerungen");
});
