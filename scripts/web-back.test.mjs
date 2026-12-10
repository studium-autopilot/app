import { afterEach, describe, expect, it } from "vitest";
import { back, link, routerInPage } from "./web-back.mjs";

/** A React tree as the page holds it: `#root`'s container fiber, the routing queue's provider and the navigation container under it. */
function app({ canGoBack, withQueue = true }) {
  const enqueued = [];
  const queue = { enqueue: (intent) => enqueued.push(intent), dequeue: () => undefined, setTransitionMode: () => undefined };
  const ref = { canGoBack: () => canGoBack, getRootState: () => ({}), goBack: () => undefined, isReady: () => true };
  const screen = { memoizedProps: { children: [] }, child: null, sibling: null };
  const container = { memoizedProps: { ref }, ref: null, child: screen, sibling: null };
  const provider = { memoizedProps: { value: withQueue ? queue : {} }, child: container, sibling: null };
  const root = { getElementById: () => ({ __reactContainer$abc: { memoizedProps: null, child: provider, sibling: null } }) };
  return { root, enqueued };
}

const realDocument = globalThis.document;
afterEach(() => {
  globalThis.document = realDocument;
});

describe("the back step in the page", () => {
  it("queues GO_BACK, as router.back() does, when the stack can go back", () => {
    const { root, enqueued } = app({ canGoBack: true });
    globalThis.document = root;
    expect(routerInPage()).toBe("went");
    expect(enqueued).toEqual([{ type: "ACTION", payload: { action: { type: "GO_BACK" } } }]);
  });

  it("does nothing on the history's first page", () => {
    const { root, enqueued } = app({ canGoBack: false });
    globalThis.document = root;
    expect(routerInPage()).toBe("nothing");
    expect(enqueued).toEqual([]);
  });

  it("says so when it can't find the router", () => {
    globalThis.document = app({ canGoBack: true, withQueue: false }).root;
    expect(routerInPage()).toBe("unreachable");
    globalThis.document = { getElementById: () => ({}) };
    expect(routerInPage()).toBe("unreachable");
  });
});

describe("a link in the page", () => {
  it("queues what expo-router's native listener queues for a link while the app runs", () => {
    const { root, enqueued } = app({ canGoBack: false });
    globalThis.document = root;
    expect(routerInPage("/einrichtung?von=obsidian&v=1")).toBe("went");
    expect(enqueued).toEqual([
      {
        type: "NAVIGATE_TO_HREF",
        payload: { href: "/einrichtung?von=obsidian&v=1", originalHref: "/einrichtung?von=obsidian&v=1", options: { event: "NAVIGATE", __internal__popToNavigator: true } },
      },
    ]);
  });

  it("fails when it can't find the router", async () => {
    const page = { url: () => "http://127.0.0.1:1/einrichtung", evaluate: async () => "unreachable" };
    await expect(link(page, "/einrichtung")).rejects.toThrow("expo-router's routing queue is not reachable in the page (/einrichtung)");
  });
});

describe("the back step", () => {
  const dialogs = "[role=dialog]";
  const page = (result, openDialogs = 0) => {
    let went = false;
    return {
      went: () => went,
      url: () => "http://127.0.0.1:1/?saDemo=1&saRoute=%2F",
      locator: () => ({ filter: () => ({ count: async () => openDialogs }) }),
      evaluate: async (fn) => {
        if (fn !== routerInPage) return "/";
        went = result === "went";
        return result;
      },
    };
  };

  it("fails naming the page when there is nothing to go back to", async () => {
    await expect(back(page("nothing"), { dialogs })).rejects.toThrow(
      "nothing to go back to: / is the first page of the history (the back swipe does nothing there)",
    );
  });

  it("goes back without a word otherwise", async () => {
    await expect(back(page("went"), { dialogs })).resolves.toBeUndefined();
  });

  it("refuses while ≡, an alert or a menu is open, which the swipe never reaches past", async () => {
    const withMenu = page("went", 1);
    await expect(back(withMenu, { dialogs })).rejects.toThrow("a dialog is open (≡, an alert, an action sheet or a menu)");
    expect(withMenu.went()).toBe(false);
  });
});
