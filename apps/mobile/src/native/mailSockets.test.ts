import { isUniError } from "@studium-autopilot/uni";
import { describe, expect, it, vi } from "vitest";

const failure = vi.hoisted(() => ({ code: "" }));

// Node has no native module; the stand-in fails every call with the code the native modules give.
vi.mock("expo", () => ({
  requireOptionalNativeModule: () => ({
    open: async () => 1,
    startTls: async () => Promise.reject(Object.assign(new Error("native"), { code: failure.code })),
    write: async () => Promise.reject(Object.assign(new Error("native"), { code: failure.code })),
    read: async () => Promise.reject(Object.assign(new Error("native"), { code: failure.code })),
    close: async () => undefined,
  }),
}));

const { nativeMailSockets } = await import("./mailSockets");

async function kindOf(code: string, call: "read" | "write" | "startTls") {
  failure.code = code;
  const sockets = nativeMailSockets();
  if (!sockets) throw new Error("the stand-in module is missing");
  const socket = await sockets.open("smtp");
  const error = await (call === "read" ? socket.read(1000) : call === "write" ? socket.write(new Uint8Array([1])) : socket.startTls()).then(
    () => null,
    (caught: unknown) => caught,
  );
  return isUniError(error) ? { kind: error.kind, host: error.host } : error;
}

describe("the native mail sockets' errors", () => {
  it("keep a certificate failure and a refused TLS step apart from the network, with the server's host only", async () => {
    expect(await kindOf("ERR_MAIL_CERTIFICATE", "read")).toEqual({ kind: "blocked-host", host: "smtpserv.uni-tuebingen.de" });
    expect(await kindOf("ERR_MAIL_TLS", "write")).toEqual({ kind: "protocol", host: "smtpserv.uni-tuebingen.de" });
    expect(await kindOf("ERR_MAIL_TLS", "startTls")).toEqual({ kind: "protocol", host: "smtpserv.uni-tuebingen.de" });
    expect(await kindOf("ERR_MAIL_TIMEOUT", "read")).toEqual({ kind: "timeout", host: "smtpserv.uni-tuebingen.de" });
    expect(await kindOf("ERR_MAIL_NETWORK", "read")).toEqual({ kind: "network", host: "smtpserv.uni-tuebingen.de" });
    expect(await kindOf("ERR_MAIL_CLOSED", "read")).toEqual({ kind: "network", host: "smtpserv.uni-tuebingen.de" });
  });
});
