import { describe, expect, it, vi } from "vitest";
import { cleanText, press, renderUi, textOf } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);

import { contrast } from "../tokens/colour";
import { PALETTES } from "../tokens/theme";
import { ActionTile } from "./ActionTile";
import { LinkCard } from "./LinkCard";
import { StatusMark } from "./StatusMark";

const LOOKS = [
  { colourSet: "obsidian", scheme: "light" },
  { colourSet: "obsidian", scheme: "dark" },
  { colourSet: "app", scheme: "light" },
  { colourSet: "app", scheme: "dark" },
] as const;

describe("StatusMark", () => {
  it("stands out by what holds now: only that has a fill, readable in every look", () => {
    for (const look of LOOKS) {
      const ui = renderUi(<StatusMark text="jetzt bis 12:00" emphasis="now" />, look);
      const fill = ui.findByType("View").style.backgroundColor as string;
      const ink = ui.findByType("Text").style.color as string;
      expect(contrast(ink, fill), JSON.stringify(look)).toBeGreaterThanOrEqual(4.5);
    }
    const [soon, later] = (["soon", "later"] as const).map((emphasis) =>
      renderUi(<StatusMark text="ab 10:00" emphasis={emphasis} />, LOOKS[0]),
    );
    expect(soon!.findByType("View").style.backgroundColor).toBeUndefined();
    expect(soon!.findByType("Text").style.color).toBe(PALETTES.obsidianLight.text);
    expect(later!.findByType("Text").style.color).toBe(PALETTES.obsidianLight.muted);
  });

  it("draws a symbol only where it has one", () => {
    expect(renderUi(<StatusMark text="x" emphasis="soon" />).findAllByType("Icon")).toHaveLength(0);
    expect(renderUi(<StatusMark text="x" emphasis="soon" symbol="phone" />).findAllByType("Icon")).toHaveLength(1);
  });
});

describe("ActionTile", () => {
  it("is a button that says its full action, and frames only the recommended one", () => {
    const onPress = vi.fn();
    const booking = renderUi(
      <ActionTile
        label="Termin"
        icon="calendar.badge.plus"
        recommended
        onPress={onPress}
        accessibilityLabel="Termin buchen"
      />,
      LOOKS[0],
    ).findByRole("button");
    expect(booking.props.accessibilityLabel).toBe("Termin buchen");
    expect(booking.style.borderColor).toBe(PALETTES.obsidianLight.accentText);
    expect(press(booking)).toBe(true);
    expect(onPress).toHaveBeenCalledTimes(1);

    const mail = renderUi(<ActionTile label="E-Mail" icon="envelope" onPress={onPress} />, LOOKS[0]).findByRole(
      "button",
    );
    expect(mail.props.accessibilityLabel).toBe("E-Mail");
    expect(mail.style.borderColor).toBe(mail.style.backgroundColor);
  });
});

describe("LinkCard", () => {
  const link = {
    name: "Alma",
    about: "Noten, Bescheinigungen",
    symbol: "building.columns",
    accessibilityLabel: "Alma, Noten, Bescheinigungen",
    accessibilityHint: "Öffnet im Browser",
  } as const;

  it("shows what the link is for beside the symbol; stacked, the label still says it", () => {
    const onPress = vi.fn();
    const beside = renderUi(<LinkCard {...link} layout="beside" onPress={onPress} />).findByRole("link");
    const stacked = renderUi(<LinkCard {...link} layout="stacked" onPress={onPress} />).findByRole("link");
    expect(cleanText(textOf(beside))).toBe("AlmaNoten, Bescheinigungen");
    expect(cleanText(textOf(stacked))).toBe("Alma");
    for (const card of [beside, stacked]) {
      expect(card.props.accessibilityLabel).toBe(link.accessibilityLabel);
      expect(card.props.accessibilityHint).toBe(link.accessibilityHint);
      expect(press(card)).toBe(true);
    }
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it("puts an everyday link's symbol on the accent and gives it more height", () => {
    const card = (lead: boolean) =>
      renderUi(<LinkCard {...link} layout="stacked" lead={lead} onPress={() => undefined} />, LOOKS[0]);
    expect(card(true).findByType("Icon").props.tintColor).toBe(PALETTES.obsidianLight.onAccent);
    expect(card(false).findByType("Icon").props.tintColor).toBe(PALETTES.obsidianLight.accentText);
    expect(Number(card(true).findByRole("link").style.minHeight)).toBeGreaterThan(
      Number(card(false).findByRole("link").style.minHeight),
    );
  });
});
