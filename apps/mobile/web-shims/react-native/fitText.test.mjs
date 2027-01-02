import { describe, expect, it, vi } from "vitest";
import { fitFloor, fitScale, watchFit } from "./fitText.js";

/** A one-line text `ems` wide in its font size, in a box `box` px wide, laid out as a browser would. */
function line(ems, box, padding = 0) {
  const style = { fontSize: "13px" };
  const text = () => ({ width: ems * Number.parseFloat(style.fontSize) });
  return {
    style,
    getBoundingClientRect: () => ({ width: box }),
    ownerDocument: {
      createRange: () => ({ selectNodeContents: () => undefined, getBoundingClientRect: text }),
      defaultView: { getComputedStyle: () => ({ paddingLeft: `${padding}px`, paddingRight: `${padding}px` }) },
    },
  };
}

describe("fitScale (adjustsFontSizeToFit on the web)", () => {
  it("keeps a text that fits at its size", () => {
    expect(fitScale(line(8, 120), 13, 0.8)).toBe(1);
  });

  it("shrinks an overflowing text until it fits, and leaves the node's size as it found it", () => {
    const node = line(10, 120);
    const scale = fitScale(node, 13, 0.5);
    expect(scale).toBeLessThan(1);
    expect(10 * 13 * scale).toBeLessThanOrEqual(120);
    expect(node.style.fontSize).toBe("13px");
  });

  it("shrinks a text that runs over by a fraction of a pixel, which cut its last letters", () => {
    const scale = fitScale(line(21.03 / 13, 20.89), 13, 0.5);
    expect(21.03 * scale).toBeLessThanOrEqual(20.89);
  });

  it("counts the box without its padding", () => {
    expect(10 * 13 * fitScale(line(10, 130, 5), 13, 0.5)).toBeLessThanOrEqual(120);
  });

  it("keeps the size in a box that isn't laid out yet", () => {
    expect(fitScale(line(10, 0), 13, 0.5)).toBe(1);
  });

  it("stops at the floor it is given", () => {
    expect(fitScale(line(20, 120), 13, 0.8)).toBe(0.8);
  });

  it("keeps the size with a floor of 1", () => {
    expect(fitFloor(1)).toBe(1);
    expect(fitScale(line(20, 120), 13, fitFloor(1))).toBe(1);
  });

  it("takes the caller's floor, else half", () => {
    expect(fitFloor(0.8)).toBe(0.8);
    expect(fitFloor(undefined)).toBe(0.5);
    expect(fitFloor(0)).toBe(0.5);
    expect(fitFloor(1.2)).toBe(0.5);
  });
});

describe("watchFit", () => {
  /** A ResizeObserver that records what it watches and lets the test report a resize. */
  function observerClass() {
    const made = [];
    class Observer {
      constructor(callback) {
        this.callback = callback;
        this.watched = [];
        this.stopped = false;
        made.push(this);
      }
      observe(target) {
        this.watched.push(target);
      }
      disconnect() {
        this.stopped = true;
      }
    }
    return { Observer, made };
  }

  it("fits again when the text itself narrows, not only its parent", () => {
    const { Observer, made } = observerClass();
    const parent = {};
    const text = { parentElement: parent };
    const fit = vi.fn();
    const stop = watchFit(text, fit, Observer);
    expect(made[0].watched).toEqual([text, parent]);
    made[0].callback();
    expect(fit).toHaveBeenCalledTimes(1);
    stop();
    expect(made[0].stopped).toBe(true);
  });

  it("does nothing where the browser has no ResizeObserver", () => {
    expect(() => watchFit({}, () => undefined, undefined)()).not.toThrow();
  });
});
