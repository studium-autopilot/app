/**
 * The signed list of an urgent fix for the page (docs/desktop.md): every file of a web export with its hash and size. It is made
 * on the same key and site as the phones' updates, so it must also name the platform and this app's exact version: page and main
 * process always come from the same version. Nothing of it is read before its signature is checked.
 */
import { verify } from "node:crypto";

export interface PageFile {
  /** In the export, with slashes: `index.html`, `_expo/static/js/…`. Only ever looked up; the disk gets the hash as the name. */
  path: string;
  sha256: string;
  size: number;
}

export interface PageManifest {
  id: string;
  createdAt: number;
  files: readonly PageFile[];
}

/** As it came, which is what the signature covers. */
export interface SignedManifest {
  text: string;
  /** The `expo-signature` header the site sends with it: `sig="…", keyid="…", alg="…"`. */
  signature: string;
}

export interface Trust {
  /** The certificate the phones carry too (`apps/mobile/certs/certificate.pem`). */
  certificate: string;
  /** `w` and the app's version, such as `w2.0.0`. */
  runtime: string;
}

export const MANIFEST_MAX_BYTES = 1024 * 1024;
/** Cloudflare Pages takes no larger file. */
const FILE_MAX_BYTES = 25 * 1024 * 1024;
const MAX_FILES = 2000;

const isFile = (file: unknown): file is PageFile => {
  const { path, sha256, size } = (file ?? {}) as Partial<PageFile>;
  return (
    typeof path === "string" &&
    path.length > 0 &&
    path.length <= 400 &&
    typeof sha256 === "string" &&
    /^[0-9a-f]{64}$/.test(sha256) &&
    Number.isSafeInteger(size) &&
    (size as number) >= 0 &&
    (size as number) <= FILE_MAX_BYTES
  );
};

/** The manifest, if our key signed it for this version of the Windows app; else null, whatever is wrong with it. */
export function readManifest(
  { text, signature }: SignedManifest,
  { certificate, runtime }: Trust,
): PageManifest | null {
  const sig = /(?:^|[\s,])sig="([A-Za-z0-9+/=]+)"/.exec(signature)?.[1];
  if (!sig || !verify("sha256", Buffer.from(text), certificate, Buffer.from(sig, "base64"))) return null;
  let parsed: Record<string, unknown> | null;
  try {
    parsed = JSON.parse(text) as Record<string, unknown> | null;
  } catch {
    return null;
  }
  const { id, platform, runtimeVersion, createdAt, files } = parsed ?? {};
  if (platform !== "windows" || runtimeVersion !== runtime) return null;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const made = typeof createdAt === "string" ? Date.parse(createdAt) : Number.NaN;
  if (!Number.isFinite(made) || !Array.isArray(files) || files.length > MAX_FILES || !files.every(isFile)) return null;
  return files.some((file) => file.path === "index.html") ? { id, createdAt: made, files } : null;
}
