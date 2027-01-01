import type { MailSummary } from "@studium-autopilot/uni";
import { describe, expect, it, vi } from "vitest";
import { blockTexts } from "../../ui/testing/pageBlocks";
import { cleanText, renderUi } from "../../ui/testing/renderUi";
vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("./mailPreviews", () => ({ usePreview: () => "" }));
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: "2026-11-16" }) }));

import { Screen } from "../../ui";
import { MailList } from "./MailList";
import { EMPTY_VIEW } from "./mailStore";

const mail = (uid: number, subject: string, receivedAt: number): MailSummary => ({
  folder: "inbox",
  generation: 1,
  uid,
  from: { name: "Prüfungsamt", address: "amt@example.org" },
  to: [],
  subject,
  receivedAt,
  seen: true,
  answered: false,
  forwarded: false,
  flagged: false,
  hasAttachments: false,
  size: 1,
  textPart: null,
});
const nothing = () => undefined;
const actions = { open: nothing, menu: nothing, toggle: nothing, remove: nothing, setSeen: nothing };

describe("MailList", () => {
  it("makes each mail a block of the page, so that a new one above doesn't move the mail being read", () => {
    const tree = renderUi(
      <Screen>
        <MailList
          view={{
            ...EMPTY_VIEW,
            mails: [
              mail(3, "Neue Frist", Date.UTC(2026, 10, 16, 9)),
              mail(2, "Raumwechsel", Date.UTC(2026, 10, 16, 7)),
              mail(1, "Rückmeldung", Date.UTC(2026, 10, 13, 7)),
            ],
          }}
          waiting=""
          empty={null}
          onMore={nothing}
          onRetry={nothing}
          rows={{ chosen: null, split: false, picked: null, actions }}
        />
      </Screen>,
    );
    const blocks = blockTexts(tree.findByType("ScrollView")).map(cleanText);
    const holding = (subject: string) => blocks.findIndex((text) => text.includes(subject));
    const order = ["Neue Frist", "Raumwechsel", "Rückmeldung"].map(holding);
    expect(order).not.toContain(-1);
    expect(new Set(order).size).toBe(3);
  });
});
