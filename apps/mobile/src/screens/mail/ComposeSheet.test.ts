import type { Mailbox } from "@studium-autopilot/uni";
import { afterEach, expect, it, vi } from "vitest";
import { fakeMail, fakeMailbox } from "../../../../../packages/uni/src/mail/testing";
import type { MailAccess } from "../../services/mail";
import type { useCompose } from "./useCompose";

/** React's hooks for one component, effects included: `renderUi` renders statically and runs none. */
const react = vi.hoisted(() => {
  type Kept = { deps: readonly unknown[]; value?: unknown; cleanup?: (() => void) | undefined };
  const slots: unknown[] = [];
  let at = 0;
  let effects: (() => void)[] = [];
  const same = (last: Kept | undefined, deps: readonly unknown[]) =>
    last?.deps.every((dep, i) => Object.is(dep, deps[i])) ?? false;
  return {
    useState<T>(initial: T): [T, (next: T) => void] {
      const slot = at++;
      if (!(slot in slots)) slots[slot] = initial;
      return [slots[slot] as T, (next) => void (slots[slot] = next)];
    },
    useMemo<T>(make: () => T, deps: readonly unknown[]): T {
      const slot = at++;
      if (!same(slots[slot] as Kept | undefined, deps)) slots[slot] = { deps, value: make() };
      return (slots[slot] as Kept).value as T;
    },
    useEffect(run: () => (() => void) | undefined, deps: readonly unknown[]) {
      const slot = at++;
      const last = slots[slot] as Kept | undefined;
      if (same(last, deps)) return;
      effects.push(() => {
        last?.cleanup?.();
        slots[slot] = { deps, cleanup: run() };
      });
    },
    render<T>(component: () => T): T {
      at = 0;
      effects = [];
      const result = component();
      for (const effect of effects) effect();
      return result;
    },
  };
});
vi.mock("react", async (original) => ({
  ...(await original<object>()),
  useEffect: react.useEffect,
  useMemo: react.useMemo,
  useState: react.useState,
}));
const sheet = vi.hoisted(() => ({ access: null as MailAccess | null }));
vi.mock("./useMailAccess", () => ({ useMailAccess: () => sheet.access }));
vi.mock("./ComposeForm", () => ({ ComposeForm: () => null }));
vi.mock("../../ui", () => ({ SheetScreen: () => null, Txt: () => null }));
const params = { modus: "antworten", ordner: "inbox", uid: "1" };
vi.mock("expo-router", () => ({ useLocalSearchParams: () => params }));
const actions = { mail: { mailSignature: async () => null, mailFrom: async () => null } };
vi.mock("../../state/store", () => ({ useActions: () => actions }));

import { ComposeSheet } from "./ComposeSheet";
import { followMailbox } from "./mailSession";

afterEach(() => followMailbox(null));

function login(account: string) {
  const { mailbox } = fakeMailbox({ folders: { INBOX: [fakeMail(1, { subject: `Mail von ${account}` })] } });
  const open = vi.fn<Mailbox["open"]>((...mail) => mailbox.open(...mail));
  const access: MailAccess = { kind: "ready", mailbox: { ...mailbox, open }, account };
  return { access, open };
}

/** The sheet as it stands under this login, once everything it read has come. */
async function sheetUnder(access: MailAccess) {
  sheet.access = access;
  react.render(ComposeSheet);
  await vi.waitFor(() => expect(react.render(ComposeSheet).props).toHaveProperty("original"));
  return react.render(ComposeSheet).props as Parameters<typeof useCompose>[0];
}

it("reads the mail it answers once: under another login its number is someone else's mail", async () => {
  const [first, second] = [login("live:zxanna1"), login("live:zxben22")];
  expect((await sheetUnder(first.access)).original?.summary.subject).toBe("Mail von live:zxanna1");
  const { original, otherAccount } = await sheetUnder(second.access);
  expect(original?.summary.subject).toBe("Mail von live:zxanna1");
  expect(otherAccount).toBe(true);
  expect(first.open).toHaveBeenCalledTimes(1);
  expect(second.open).not.toHaveBeenCalled();
});
