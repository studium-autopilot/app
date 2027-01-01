import { expect, it, vi } from "vitest";
import type * as Store from "../../state/store";
import type { DocumentsSnapshot, FolderContents, FolderRow } from "../../state/documents";
import { renderUi } from "../../ui/testing/renderUi";
import { folderKey } from "./treeModel";
import type { TreeMemory } from "./useTreeOpen";

const visits = vi.hoisted(() => ({ asked: [] as string[][], documents: null as unknown }));

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => ({
  ...(await import("../../ui/testing/rnMocks")).rnMocks.expoRouter,
  // The student comes to the page: what it does then runs at once.
  useFocusEffect: (come: () => void) => come(),
}));
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../../native/desktopPlatform", () => ({ desktopScreens: () => false }));
vi.mock("./useFileActions", () => ({ useFileActions: () => ({}) }));
vi.mock("./useSeenOnLeave", () => ({ useSeenOnLeave: () => () => undefined }));
vi.mock("../../state/store", async (original) => ({
  ...(await original<typeof Store>()),
  useSnapshotSelector: (select: (snapshot: unknown) => unknown) => select({ documents: visits.documents }),
  useActions: () => ({
    documents: {
      visitFolders: async (folders: readonly string[]) => void visits.asked.push([...folders]),
      markChangesSeen: async () => undefined,
    },
  }),
}));

const { ModuleTree } = await import("./ModuleTree");

const folder = (id: string, title: string) =>
  ({
    id,
    title,
    moduleCode: null,
    fileCount: 1,
    newCount: 0,
    change: null,
    session: null,
    empty: false,
  }) as unknown as FolderRow;
const contents = (row: FolderRow, folders: FolderRow[]) =>
  ({
    folder: row,
    ancestors: [],
    folders,
    files: [],
    items: [],
    page: [],
    pageChange: null,
    order: folders.map((one) => ({ kind: "folder", id: one.id })),
  }) as unknown as FolderContents;

it("reads the folders standing open again when the student comes back to the module's page, not the closed ones", () => {
  const [module, open, closed] = [folder("module:B110", "B110"), folder("20", "Skripte"), folder("21", "Übungen")];
  const all = new Map([module, open, closed].map((row) => [row.id, contents(row, [])]));
  all.set(module.id, contents(module, [open, closed]));
  visits.documents = {
    folder: (id: string) => all.get(id) ?? null,
    file: () => null,
    coursePages: [],
    newFiles: [],
  } as unknown as DocumentsSnapshot;
  const memory: TreeMemory = {
    hand: new Map([[folderKey(open.id), true]]),
    setHand: () => undefined,
    query: "",
    setQuery: () => undefined,
  };
  renderUi(
    <ModuleTree
      contents={all.get(module.id) as FolderContents}
      today="2026-11-09"
      selection={{ selecting: false, selected: new Set(), onSelected: () => undefined }}
      own={null}
      memory={memory}
    />,
  );
  expect(visits.asked).toEqual([[module.id, open.id]]);
});
