import { describe, expect, it } from "vitest";
import { isUniError } from "@studium-autopilot/uni";
import { MAIL_CACHE_DIR } from "../services/mail";
import { DESKTOP_ATTACHMENTS, type DesktopBridge, type DesktopMail } from "./desktopBridge";
import { createDesktopFiles } from "./desktopFiles";
import { desktopMailSockets } from "./desktopMail";

describe("the Postfach in the Windows app", () => {
  it("keeps attachments where the main process opens them from: its attachment folder, not the student's", () => {
    expect(DESKTOP_ATTACHMENTS).toBe(MAIL_CACHE_DIR);
    const bridge = { documentsFolder: "C:\\Users\\a\\Documents\\Studium Autopilot", attachmentsFolder: "C:\\Users\\a\\AppData\\Local\\Temp\\Studium Autopilot\\postfach" };
    const files = createDesktopFiles(bridge as DesktopBridge);
    expect(files.uri("tmp/postfach/k3x9/Merkblatt Prüfung.pdf")).toBe("file:///C:/Users/a/AppData/Local/Temp/Studium%20Autopilot/postfach/k3x9/Merkblatt%20Pr%C3%BCfung.pdf");
    expect(files.uri("Documents/S100/Folien.pdf")).toBe("file:///C:/Users/a/Documents/Studium%20Autopilot/S100/Folien.pdf");
    // Downloads in flight have no place to open.
    expect(files.uri("tmp/document-sync/a.part")).toBe("");
    expect(files.uri("tmp/postfachx/a.pdf")).toBe("");
  });

  it("names only the server to the main process, and throws its refusals as the UniError the mail code expects", async () => {
    const calls: unknown[][] = [];
    const mail: DesktopMail = {
      open: async (server) => (calls.push(["open", server]), { ok: true, value: 7 }),
      write: async (id) => (calls.push(["write", id]), { ok: false, error: { kind: "blocked-host", host: "mailserv.uni-tuebingen.de", status: null } }),
      read: async (id, timeoutMs) => (calls.push(["read", id, timeoutMs]), { ok: true, value: new Uint8Array([42]) }),
      startTls: async (id) => (calls.push(["startTls", id]), { ok: true, value: null }),
      close: async (id) => void calls.push(["close", id]),
    };
    const socket = await desktopMailSockets(mail).open("imap");
    expect(await socket.read(60_000)).toEqual(new Uint8Array([42]));
    const refusal = await socket.write(new Uint8Array([1])).catch((error: unknown) => error);
    expect(isUniError(refusal) && refusal.kind).toBe("blocked-host");
    await socket.startTls();
    await socket.close();
    expect(calls).toEqual([["open", "imap"], ["read", 7, 60_000], ["write", 7], ["startTls", 7], ["close", 7]]);
  });
});
