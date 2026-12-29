import { describe, expect, it } from "vitest";
import { holdClose } from "./quitHold";

describe("closing the window", () => {
  it("waits for the uploads each time, also after the student chose to stay with an unsent mail", async () => {
    let onClose: (event: { preventDefault(): void }) => void = () => undefined;
    let holds = 0;
    let closed = 0;
    const window = {
      on: (_: "close", listener: typeof onClose) => void (onClose = listener),
      isDestroyed: () => false,
      close: () => {
        let stopped = false;
        onClose({ preventDefault: () => void (stopped = true) });
        if (!stopped) closed++;
      },
    };
    const held = holdClose(window, async () => void holds++);
    window.close();
    await expect.poll(() => closed).toBe(1);
    held.stayedOpen();
    window.close();
    expect(closed).toBe(1);
    await expect.poll(() => closed).toBe(2);
    expect(holds).toBe(2);
  });
});
