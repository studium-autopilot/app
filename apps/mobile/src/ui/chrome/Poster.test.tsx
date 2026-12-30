import { describe, expect, it, vi } from "vitest";
import { renderUi, testEnv, textOf, type UiNode } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../testing/rnMocks")).rnMocks.expoRouter);

const pageTop = vi.hoisted(() => vi.fn((_scroll: unknown, _top: number) => false));
vi.mock("./pageTop", () => ({ usePageTop: pageTop }));

import { Button } from "../primitives/Button";
import { Txt } from "../primitives/Text";
import { POSTER } from "../tokens/theme";
import { Poster } from "./Poster";

const poster = (
  <Poster
    title="Lernplan"
    headline="Ein Satz."
    text="Und einer dazu."
    art={() => null}
    quiet={<Button label="Später" variant="quiet" onPress={() => undefined} />}
  >
    <Button label="Los" variant="main" onPress={() => undefined} />
  </Poster>
);
const PHONE = { width: 393, height: 852 };
const PAD = { width: 1366, height: 1024 };

/** Where in the page the node `is` names comes. */
const place = (nodes: readonly UiNode[], is: (node: UiNode) => boolean) => nodes.findIndex(is);
const isArt = (node: UiNode) => node.props["aria-hidden"] === true;
const says = (text: string) => (node: UiNode) => node.type === "Text" && textOf(node).includes(text);
/** The innermost view around both `a` and `b`. */
const around = (nodes: readonly UiNode[], a: string, b: string) =>
  nodes.filter((node) => textOf(node).includes(a) && textOf(node).includes(b)).at(-1)!;

describe("Poster", () => {
  it("stands the picture over the words on a phone, beside them where the page is wide", () => {
    const phone = renderUi(poster, PHONE).all();
    expect(place(phone, isArt)).toBeLessThan(place(phone, says("Ein Satz.")));
    const pad = renderUi(poster, PAD).all();
    expect(place(pad, isArt)).toBeGreaterThan(place(pad, says("Ein Satz.")));
  });

  it("puts the way past it on the page's foot on a phone, under the button where the page is wide", () => {
    const nextToButton = (size: typeof PHONE) =>
      !textOf(around(renderUi(poster, size).all(), "Los", "Später")).includes("Ein Satz.");
    expect(nextToButton(PHONE)).toBe(false);
    expect(nextToButton(PAD)).toBe(true);
  });

  it("scrolls to its top when ≡'s row of its page is tapped", () => {
    const page = renderUi(poster, PHONE).findByType("ScrollView");
    expect(pageTop).toHaveBeenLastCalledWith(page.props.ref, 0);
    expect(page.props.ref).toBeDefined();
  });

  it("keeps the picture from a screen reader and heads the page with the sentence", () => {
    const tree = renderUi(poster, PHONE);
    expect(tree.all().find(isArt)?.props.accessibilityElementsHidden).toBe(true);
    expect(tree.findAllByRole("header").map(textOf).join(" ")).toContain("Ein Satz.");
  });

  it("colours its own words, in light and dark alike, and nothing beside it", () => {
    for (const scheme of ["light", "dark"] as const) {
      const page = (
        <>
          <Txt variant="body">Daneben</Txt>
          {poster}
        </>
      );
      const nodes = renderUi(page, { ...PHONE, scheme }).all();
      expect(testEnv.scheme).toBe(scheme);
      expect(nodes.find(says("Und einer dazu."))?.style.color).toBe(POSTER.text);
      expect(nodes.find(says("Daneben"))?.style.color).not.toBe(scheme === "light" ? POSTER.text : undefined);
    }
  });
});
