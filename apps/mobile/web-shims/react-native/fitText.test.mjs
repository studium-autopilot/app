import { describe, expect, it, vi } from "vitest";
import { fitFloor, fitScale, watchFit } from "./fitText.js";

/** A one-line text `ems` wide in its font size, in a box `box` px wide, laid out as a browser would. */
function line(ems, box) {
  const style = { fontSize: "13px" };
  return {
    style,
    clientWidth: box,
    get scrollWidth() {
      return Math.max(box, Math.ceil(ems * Number.parseFloat(style.fontSize)));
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
