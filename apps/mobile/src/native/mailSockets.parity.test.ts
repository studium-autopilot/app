import { readFileSync } from "node:fs";
import { MAIL_SERVERS } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";

/**
 * `mailSockets.ts` runs unchanged on iOS and Android because both halves of `modules/mail-socket` offer the same module: these
 * tests read the TypeScript interface, the Swift module and the Kotlin module and hold them to one API (names, arguments,
 * results), one set of error codes, the same hosts and the same timing. What the code does behind the API: the JUnit tests in
 * `android/jvm-test` and `android/src/androidTest`, and the Mac's check for iOS (docs/mail.md).
 */
const MODULE = new URL("../../modules/mail-socket/", import.meta.url);
const source = (path: string, base: URL = MODULE) => readFileSync(new URL(path, base), "utf8");
const KOTLIN_DIR = "android/src/main/java/io/github/pdotwalt/studiumautopilot/mailsocket/";

const ts = source("mailSockets.ts", new URL("./", import.meta.url));
const swift = source("ios/MailSocketModule.swift");
const swiftConnection = source("ios/MailConnection.swift");
const kotlin = source(`${KOTLIN_DIR}MailSocketModule.kt`);
const kotlinErrors = source(`${KOTLIN_DIR}MailError.kt`);
const kotlinServers = source(`${KOTLIN_DIR}MailServer.kt`);
const kotlinConnection = source(`${KOTLIN_DIR}MailConnection.kt`);
const config = JSON.parse(source("expo-module.config.json")) as {
  platforms: string[];
  apple: { modules: string[] };
  android: { modules: string[] };
};

type Kind = "string" | "int" | "double" | "bytes";
interface Signature {
  args: { name: string; kind: Kind }[];
  result: "none" | "int" | "bytes?";
}

const SWIFT_KINDS: Record<string, Kind> = { String: "string", Int: "int", Double: "double", Data: "bytes" };
const KOTLIN_KINDS: Record<string, Kind> = { String: "string", Int: "int", Double: "double", ByteArray: "bytes" };
const TS_KINDS: Record<string, Kind | "number"> = {
  MailServer: "string",
  string: "string",
  number: "number",
  Uint8Array: "bytes",
};

function all(text: string, pattern: RegExp): RegExpExecArray[] {
  return [...text.matchAll(pattern)];
}

function kindOf(table: Record<string, Kind>, type: string): Kind {
  const kind = table[type.trim()];
  if (!kind) throw new Error(`no kind for ${type}`);
  return kind;
}

/** `AsyncFunction("read") { (id: Int, timeoutMs: Double) -> Data? in` */
function swiftFunctions(): Map<string, Signature> {
  const found = all(swift, /AsyncFunction\("(\w+)"\) \{ \(([^)]*)\)(?: -> ([\w?]+))? in/g);
  return new Map(
    found.map(([, name, params, result]) => [
      name!,
      {
        args: params!.split(",").map((param) => {
          const [argName, type] = param.split(":").map((part) => part.trim());
          return { name: argName!, kind: kindOf(SWIFT_KINDS, type!) };
        }),
        result:
          result === undefined
            ? "none"
            : result === "Int"
              ? "int"
              : result === "Data?"
                ? "bytes?"
                : (`?${result}` as never),
      },
    ]),
  );
}

/** `AsyncFunction("read") Coroutine { id: Int, timeoutMs: Double -> calls.read(id, timeoutMs) }`, results from `MailCalls`. */
function kotlinFunctions(): Map<string, Signature> {
  const results = new Map(
    all(kotlin, /suspend fun (\w+)\([^)]*\)(?:: ([\w?]+))? = off/g).map(([, name, result]) => [name!, result]),
  );
  const found = all(kotlin, /AsyncFunction\("(\w+)"\) Coroutine \{ ([^>]*) -> calls\.(\w+)\(/g);
  return new Map(
    found.map(([, name, params, call]) => {
      expect(call, `${name} calls MailCalls' function of its name`).toBe(name);
      const result = results.get(call!);
      return [
        name!,
        {
          args: params!.split(",").map((param) => {
            const [argName, type] = param.split(":").map((part) => part.trim());
            return { name: argName!, kind: kindOf(KOTLIN_KINDS, type!) };
          }),
          result:
            result === undefined
              ? "none"
              : result === "Int"
                ? "int"
                : result === "ByteArray?"
                  ? "bytes?"
                  : (`?${result}` as never),
        },
      ];
    }),
  );
}

/** The interface `mailSockets.ts` calls: `read(id: number, timeoutMs: number): Promise<Uint8Array | null>;` */
function tsFunctions(): Map<string, { args: { name: string; kind: Kind | "number" }[]; result: string }> {
  const body = /interface MailSocketModule \{([^}]*)\}/.exec(ts)?.[1] ?? "";
  return new Map(
    all(body, /(\w+)\(([^)]*)\): Promise<([^>]+)>;/g).map(([, name, params, result]) => [
      name!,
      {
        args: params!.split(",").map((param) => {
          const [argName, type] = param.split(":").map((part) => part.trim());
          const kind = TS_KINDS[type!];
          if (!kind) throw new Error(`no kind for ${type}`);
          return { name: argName!, kind };
        }),
        result: result!,
      },
    ]),
  );
}

/** Expo's code for a Swift exception class: `MailUnknownServerException` → `ERR_MAIL_UNKNOWN_SERVER`. */
function expoCode(className: string): string {
  return `ERR_${className
    .replace(/Exception$/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toUpperCase()}`;
}

describe("the mail-socket module is one API on iOS and Android, the one mailSockets.ts calls", () => {
  it("is listed for both platforms under the name the app asks for", () => {
    expect(config.platforms).toEqual(["apple", "android"]);
    expect(config.apple.modules).toEqual(["MailSocketModule"]);
    expect(config.android.modules).toEqual(["io.github.pdotwalt.studiumautopilot.mailsocket.MailSocketModule"]);
    expect(swift).toContain('Name("MailSocket")');
    expect(kotlin).toContain('Name("MailSocket")');
    expect(ts).toContain('requireOptionalNativeModule<MailSocketModule>("MailSocket")');
  });

  it("has the same functions with the same arguments and results on both platforms", () => {
    const ios = swiftFunctions();
    const android = kotlinFunctions();
    expect([...ios.keys()].sort()).toEqual(["close", "open", "read", "startTls", "write"]);
    expect(Object.fromEntries(android)).toEqual(Object.fromEntries(ios));
    // No other function of any kind on Android.
    expect(all(kotlin, /\b(?:AsyncFunction|Function|Property|Events)\("/g)).toHaveLength(ios.size);
  });

  it("is what mailSockets.ts calls: the same names, argument kinds and results", () => {
    const ios = swiftFunctions();
    const calls = tsFunctions();
    expect([...calls.keys()].sort()).toEqual([...ios.keys()].sort());
    for (const [name, signature] of ios) {
      const call = calls.get(name)!;
      expect(
        call.args.map((arg) => arg.name),
        name,
      ).toEqual(signature.args.map((arg) => arg.name));
      expect(
        call.args.map((arg) => arg.kind),
        name,
      ).toEqual(signature.args.map((arg) => (arg.kind === "int" || arg.kind === "double" ? "number" : arg.kind)));
      expect(call.result, name).toBe({ none: "void", int: "number", "bytes?": "Uint8Array | null" }[signature.result]);
    }
  });

  it("closes every connection when the module goes away, on both platforms", () => {
    expect(swift).toMatch(/OnDestroy \{\s*Task \{ await self\.connections\.closeAll\(\) \}/);
    expect(kotlin).toMatch(/OnDestroy \{ calls\.closeAll\(\) \}/);
  });

  it("fails with the same error codes, and only a timeout's code says TIMEOUT (what mailSockets.ts reads)", () => {
    const ios = all(swift, /final class (Mail\w+Exception)\b/g).map(([, name]) => expoCode(name!));
    const android = all(kotlinErrors, /^\s+[A-Z_]+\("(ERR_MAIL_[A-Z_]+)"/gm).map(([, code]) => code!);
    expect(ios.sort()).toEqual([
      "ERR_MAIL_CERTIFICATE",
      "ERR_MAIL_CLOSED",
      "ERR_MAIL_NETWORK",
      "ERR_MAIL_TIMEOUT",
      "ERR_MAIL_TLS",
      "ERR_MAIL_UNKNOWN_SERVER",
    ]);
    expect(android.sort()).toEqual(ios);
    expect(ios.filter((code) => code.includes("TIMEOUT"))).toEqual(["ERR_MAIL_TIMEOUT"]);
    // Android throws the code it names, never one Expo derives from another class name.
    expect(kotlin).toMatch(
      /class MailCodedException\(error: MailException\) : CodedException\(error\.code, error\.message, null\)/,
    );
  });

  it("connects to the same two servers, which are packages/uni's", () => {
    const ios = Object.fromEntries(
      all(swiftConnection, /case \.(\w+): return \("([\w.-]+)", (\d+), (true|false)\)/g).map(
        ([, role, host, port, tls]) => [
          role,
          { host, port: Number(port), tls: tls === "true" ? "implicit" : "starttls" },
        ],
      ),
    );
    const android = Object.fromEntries(
      all(kotlinServers, /[A-Z]+\("(\w+)", "([\w.-]+)", (\d+), (true|false)\)/g).map(([, role, host, port, tls]) => [
        role,
        { host, port: Number(port), tls: tls === "true" ? "implicit" : "starttls" },
      ]),
    );
    expect(ios).toEqual(MAIL_SERVERS);
    expect(android).toEqual(MAIL_SERVERS);
  });

  it("reads at most 64 KB at a time and ends a call a second after its timeout, on both platforms", () => {
    expect(swiftConnection).toContain("maxLength: 65_536");
    expect(kotlinConnection).toContain("READ_MAX = 65_536");
    expect(swiftConnection).toContain(".milliseconds(Int(ms) + 1000)");
    expect(kotlinConnection).toContain("WATCHDOG_GRACE_MS = 1_000L");
  });
});
