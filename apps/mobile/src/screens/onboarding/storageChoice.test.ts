import { describe, expect, it } from "vitest";
import { createStorageChoice, shownPlace } from "./storageChoice";

describe("the place for the documents, picked on the login's page", () => {
  it("is stored before the sign-in goes on, the last pick last", async () => {
    const stored: string[] = [];
    const place = createStorageChoice(async (root) => {
      await new Promise((resolve) => setTimeout(resolve, root === "icloud" ? 20 : 1));
      stored.push(root);
    });
    place.pick("icloud");
    place.pick("device");
    await place.settled();
    expect(stored).toEqual(["icloud", "device"]);
  });

  it("shows what is stored once it has loaded, and a pick while it is written", () => {
    expect(shownPlace(null, { chosen: null, active: "device" })).toBe("device");
    expect(shownPlace(null, { chosen: "icloud", active: "device" })).toBe("icloud");
    expect(shownPlace("device", { chosen: "icloud", active: "icloud" })).toBe("device");
  });

  it("holds nobody back without a pick, nor after a write that failed", async () => {
    const place = createStorageChoice(() => Promise.reject(new Error("full")));
    await place.settled();
    place.pick("icloud");
    await expect(place.settled()).resolves.toBeUndefined();
  });
});
