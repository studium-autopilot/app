/**
 * Web harness only (`saCentral=bundled`, web-shot `--central bundled`): the central data's server for a page without the demo. It
 * serves the snapshot bundled with packages/demo, as demo mode reads it (`services/demoCentral.ts`), so the first start has the
 * groups and shows its interests step. The bundler hands over parsed JSON, not the published bytes: each file goes out as its
 * JSON text, under a manifest naming that text's size and checksum. Any other address is offline, as without the switch.
 */
import { CENTRAL_BASE_URL, CENTRAL_FILE_NAMES, type HttpBytes } from "@studium-autopilot/core";
import { UniError } from "@studium-autopilot/uni";
import { DEMO_CENTRAL_FILES, DEMO_CENTRAL_MANIFEST } from "../services/demoCentral";

export function bundledCentralGet(sha256: (bytes: Uint8Array) => Promise<string>): (url: string) => Promise<HttpBytes> {
  const encoder = new TextEncoder();
  const bodies = new Map<string, Uint8Array>(
    CENTRAL_FILE_NAMES.flatMap((name) =>
      DEMO_CENTRAL_FILES[name] === undefined ? [] : [[name, encoder.encode(JSON.stringify(DEMO_CENTRAL_FILES[name]))]],
    ),
  );
  let manifest: Promise<Uint8Array> | null = null;
  const manifestBytes = async (): Promise<Uint8Array> => {
    const files: Record<string, { sha256: string; groesse: number }> = {};
    for (const [name, bytes] of bodies) files[name] = { sha256: await sha256(bytes), groesse: bytes.length };
    return encoder.encode(JSON.stringify({ ...(DEMO_CENTRAL_MANIFEST as object), dateien: files }));
  };
  return async (url) => {
    if (!url.startsWith(CENTRAL_BASE_URL)) throw new UniError("network", { host: new URL(url).host });
    const name = url.slice(CENTRAL_BASE_URL.length).split("?")[0] ?? "";
    if (name === "manifest.json") return { status: 200, bytes: await (manifest ??= manifestBytes()) };
    const body = bodies.get(name);
    return body ? { status: 200, bytes: body } : { status: 404, bytes: new Uint8Array() };
  };
}
