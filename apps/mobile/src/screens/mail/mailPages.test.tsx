import type { Mailbox, MailMessage } from "@studium-autopilot/uni";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeMail, fakeMailbox } from "../../../../../packages/uni/src/mail/testing";
import { renderUi } from "../../ui/testing/renderUi";
import { startFields } from "./composeFields";
import { markMails } from "./mailChanges";
import { followMailbox, knownMail, loadFolder, openMail } from "./mailSession";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => ({
  ...(await import("../../ui/testing/rnMocks")).rnMocks.expoRouter,
  useFocusEffect: () => undefined,
  usePreventRemove: () => undefined,
}));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("../../native/desktopPlatform", () => ({ desktopScreens: () => false }));
vi.mock("../../platform/copyText", () => ({ copyText: async () => true }));
vi.mock("../../platform/openDocument", () => ({}));
vi.mock("../../platform/pickFiles", () => ({ pickFiles: async () => ({ files: [], tooLarge: [] }) }));
// The rest of the conversation comes by an effect, which this render runs none of.
vi.mock("./MailConversation", () => ({ MailConversation: () => null }));
vi.mock("../../state/store", () => ({
  shallowEqual: Object.is,
  useActions: () => ({ mail: {} }),
  useSnapshotSelector: <T,>(select: (s: object) => T) => select({ study: { catalog: {} }, clock: { now: () => 0 } }),
}));

import { ComposeForm } from "./ComposeForm";
import { MailPage } from "./MailPage";
import { useCompose } from "./useCompose";

afterEach(() => followMailbox(null));

const AT = { folder: "inbox", uid: 1 } as const;
const nothing = () => undefined;
const NO_LINK = { to: "", cc: "", bcc: "", subject: "", text: "" };

async function openedMail(): Promise<{ mailbox: Mailbox; message: MailMessage }> {
  const { mailbox } = fakeMailbox({ folders: { INBOX: [fakeMail(1, {})] } });
  await loadFolder(mailbox, "inbox", "first", 0);
  const result = await openMail(mailbox, "inbox", 1);
  if (result.kind !== "ok") throw new Error(result.kind);
  return { mailbox, message: result.value };
}

describe("a mail's page beside the list", () => {
  it("says it is flagged once the list's menu flagged it", async () => {
    const { mailbox } = await openedMail();
    const page = () =>
      renderUi(
        <MailPage
          mailbox={mailbox}
          {...AT}
          filter={null}
          back={false}
          onClose={nothing}
          onTurn={nothing}
          onOpen={nothing}
          onSearch={nothing}
        />,
      ).text();
    expect(page()).not.toContain("markiert");
    await markMails(mailbox, [knownMail(mailbox, AT)!], "flagged", true);
    expect(page()).toContain("markiert");
  });
});

describe("a mail begun with another Uni-Login", () => {
  it("stays readable, and neither goes out nor is kept", async () => {
    const { mailbox, message } = await openedMail();
    const asked: string[] = [];
    const watched = new Proxy(mailbox, {
      get: (target, name: keyof Mailbox) => (asked.push(name), target[name]),
    });
    const form = {
      mailbox: watched,
      otherAccount: true,
      original: message,
      from: "anna@example.org",
      mode: "weiterleiten",
    } as const;
    const fields = startFields("weiterleiten", message, { ...NO_LINK, to: "ben@example.org" }, null);
    const sheet = renderUi(<ComposeForm {...form} title="Weiterleiten" start={fields} />);
    expect(sheet.text()).toContain("mit einem anderen Uni-Login begonnen");

    const ways: (() => Promise<boolean>)[] = [];
    function Held() {
      const { send, save } = useCompose({ ...form, fields });
      ways.push(send, save);
      return null;
    }
    renderUi(<Held />);
    expect(await Promise.all(ways.map((way) => way()))).toEqual([false, false]);
    expect(asked).toEqual([]);
  });
});
