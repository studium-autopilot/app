/** Stores with flashcards for the tests of the session and of the cards' actions. */
import { createAppStore, type AppStoreHandle } from "../../state/appStore";
import { createTestEnvironment } from "./nodeDeps";

const stores: AppStoreHandle[] = [];
/** For `afterEach`: every store a test left open. */
export async function closeStores() {
  while (stores.length) await stores.pop()?.close();
}

/** A restart: the store closes before the test's end. */
export async function close(store: AppStoreHandle) {
  stores.splice(stores.indexOf(store), 1);
  await store.close();
}

/** A store with one deck of two basic cards and a clock the test moves. */
export async function twoCards() {
  let now = Date.UTC(2026, 10, 9, 9, 0);
  const clock = { now: () => now };
  const env = createTestEnvironment();
  const open = async () => {
    const opened = createAppStore({ ...env.deps(clock), autoRefresh: false });
    stores.push(opened);
    await opened.ready;
    return opened;
  };
  const store = await open();
  const deckId = await store.actions.learning.addDeck({ title: "Statistik", moduleCode: "S110" });
  await (
    await store.actions.learning.previewImport(deckId, "Mittelwert :: Summe durch n\n\nMedian :: der mittlere Wert")
  ).apply();
  return { store, env, open, deckId, advance: (ms: number) => (now += ms) };
}
