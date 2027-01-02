import type { IpcMain } from "electron";

import { registerIpc, type IpcDeps } from "./ipc";

import { vi } from "vitest";

type Handler = (event: unknown, ...args: unknown[]) => unknown;

export const VALID_REQUEST = {
  url: "https://ovidius.uni-tuebingen.de/ilias.php",
  method: "GET" as const,
  headers: { "x-renderer": "should-be-stripped" },
  body: null,
  redirect: "follow" as const,
  timeoutMs: 10_000,
  maxBytes: 1024,
  allowedHosts: ["ovidius.uni-tuebingen.de"],
  anonymous: false,
};

export function setupHarness() {
  const handlers = new Map<string, Handler>();
  const syncHandlers = new Map<string, Handler>();
  const touched = vi.fn();
  const rejectTouch = () => {
    touched();
    throw new Error("handler body should not have run");
  };
  const deps = {
    info: {
      appVersion: "1.0.11",
      documentsFolder: "C:\\Docs",
      attachmentsFolder: "C:\\Temp",
      remindersWhenClosed: false,
      pageMadeAt: null,
      startedInBackground: false,
    },
    gate: { text: rejectTouch, download: rejectTouch, clearCookies: rejectTouch },
    central: rejectTouch,
    suggest: rejectTouch,
    databases: {
      open: rejectTouch,
      exec: rejectTouch,
      run: rejectTouch,
      all: rejectTouch,
      get: rejectTouch,
      close: rejectTouch,
      closeAll: rejectTouch,
    },
    secrets: { get: rejectTouch, set: rejectTouch, delete: rejectTouch },
    files: {
      exists: rejectTouch,
      list: rejectTouch,
      mkdir: rejectTouch,
      move: rejectTouch,
      adopt: rejectTouch,
      remove: rejectTouch,
      size: rejectTouch,
      modifiedAt: rejectTouch,
      hashFile: rejectTouch,
      removeEmptyDirectory: rejectTouch,
      stat: rejectTouch,
      readBytes: rejectTouch,
      writeBytes: rejectTouch,
      ensureLocal: rejectTouch,
      pageTexts: rejectTouch,
      removeTree: rejectTouch,
      openWriter: rejectTouch,
      writeChunk: rejectTouch,
      closeWriter: rejectTouch,
    },
    mail: {
      open: rejectTouch,
      write: rejectTouch,
      read: rejectTouch,
      startTls: rejectTouch,
      close: rejectTouch,
      closeAll: rejectTouch,
    },
    openDocument: rejectTouch,
    revealDocuments: rejectTouch,
    relay: {
      availability: rejectTouch,
      list: rejectTouch,
      read: rejectTouch,
      write: rejectTouch,
      full: rejectTouch,
      cleanUp: rejectTouch,
      live: rejectTouch,
      inSpace: rejectTouch,
      uploadsDone: rejectTouch,
      keeper: {
        create: rejectTouch,
        join: rejectTouch,
        issueCode: rejectTouch,
        members: rejectTouch,
        remove: rejectTouch,
        leave: rejectTouch,
        deletionsWaiting: rejectTouch,
        deleteSpace: rejectTouch,
      },
    },
    relayFlushed: rejectTouch,
    setAppearance: rejectTouch,
    reminders: { replace: rejectTouch },
    toasts: { show: rejectTouch, takeOpened: rejectTouch },
    zoom: rejectTouch,
    drawn: rejectTouch,
    dataUse: rejectTouch,
  } as unknown as IpcDeps;

  registerIpc(
    {
      handle: (channel: string, run: Handler) => handlers.set(channel, run),
      on: (channel: string, run: Handler) => syncHandlers.set(channel, run),
    } as unknown as IpcMain,
    deps,
  );

  const invoke = (channel: string, ...args: unknown[]) =>
    Promise.resolve(
      handlers.get(channel)?.({ senderFrame: { url: "app://studium/" }, sender: { isDestroyed: () => true } }, ...args),
    );

  return { handlers, syncHandlers, invoke, touched };
}
