import { describe, expect, it } from "vitest";
import { announce } from "./announce.js";

/** A document with just what the live region needs. */
function fakeDocument() {
  const children = [];
  const document = {
    body: { appendChild: (node) => (children.push(node), (node.isConnected = true), node) },
    createElement: () => {
      const attributes = {};
      return { attributes, isConnected: false, ownerDocument: document, textContent: "", setAttribute: (key, value) => (attributes[key] = value) };
    },
  };
  return { document, children };
}

const now = (run) => run();

describe("announcing on the web", () => {
  it("writes into one hidden polite live region, never into a log that grows", () => {
    const { document, children } = fakeDocument();
    announce("Aktualisiert", document, now);
    announce("Aktualisiert", document, now);
    announce("3 neue Unterlagen", document, now);
    expect(children).toHaveLength(1);
    expect(children[0].attributes["aria-live"]).toBe("polite");
    expect(children[0].attributes.style).toContain("clip:rect(0 0 0 0)");
    expect(children[0].textContent).toBe("3 neue Unterlagen");
  });

  it("empties the region before the text, so a repeat is read again", () => {
    const { document, children } = fakeDocument();
    const waiting = [];
    announce("Gesendet.", document, (run) => waiting.push(run));
    expect(children[0].textContent).toBe("");
    waiting.forEach((run) => run());
    expect(children[0].textContent).toBe("Gesendet.");
  });

  it("does nothing without a page (export time)", () => {
    expect(() => announce("x", undefined, now)).not.toThrow();
  });
});
