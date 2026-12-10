import { describe, expect, it } from "vitest";
import { untilAborted } from "./abortable";

describe("untilAborted", () => {
  it("passes the read's value and error on while the signal is quiet", async () => {
    const controller = new AbortController();
    expect(await untilAborted(Promise.resolve("body"), controller.signal)).toBe("body");
    await expect(untilAborted(Promise.reject(new Error("reset")), controller.signal)).rejects.toThrow("reset");
  });

  it("ends a read that never finishes when the signal fires, and one whose signal fired before", async () => {
    const controller = new AbortController();
    const hung = untilAborted(new Promise<string>(() => undefined), controller.signal);
    controller.abort();
    await expect(hung).rejects.toThrow("aborted");
    await expect(untilAborted(new Promise<string>(() => undefined), controller.signal)).rejects.toThrow("aborted");
  });
});
