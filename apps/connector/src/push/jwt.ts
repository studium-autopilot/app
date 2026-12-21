/**
 * The JSON Web Tokens the push services take (docs/connector.md › Files › Push): ES256 for APNs, with the .p8 key Apple gives
 * (PKCS#8, P-256), and RS256 for Google's OAuth, with a service account's key (PKCS#8, RSA). Signed with WebCrypto, which workerd
 * and Node both have; a key that doesn't import or can't sign is null, so the sender counts as unset rather than failing each push.
 */
export type JwtAlgorithm = "ES256" | "RS256";

const IMPORT: Record<JwtAlgorithm, EcKeyImportParams | RsaHashedImportParams> = {
  ES256: { name: "ECDSA", namedCurve: "P-256" },
  RS256: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
};
const SIGN: Record<JwtAlgorithm, AlgorithmIdentifier | EcdsaParams> = {
  ES256: { name: "ECDSA", hash: "SHA-256" },
  RS256: { name: "RSASSA-PKCS1-v1_5" },
};

const base64url = (bytes: Uint8Array): string => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const part = (value: Record<string, unknown>) => base64url(new TextEncoder().encode(JSON.stringify(value)));

/** The DER bytes of a PEM `PRIVATE KEY` block (PKCS#8), or null. */
function pkcs8Of(pem: string): Uint8Array<ArrayBuffer> | null {
  const match = /-----BEGIN PRIVATE KEY-----([A-Za-z0-9+/=\s]+)-----END PRIVATE KEY-----/.exec(
    pem.replace(/\\n/g, "\n"),
  );
  if (!match?.[1]) return null;
  try {
    const binary = atob(match[1].replace(/\s+/g, ""));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

/**
 * The signing key in `pem`, or null when it isn't a PKCS#8 key of that algorithm or can't sign with it: an RSA key under 496 bits
 * imports but can't hold an RS256 signature, so one trial signature (once per sender) decides.
 */
export async function importSigningKey(pem: string, algorithm: JwtAlgorithm): Promise<CryptoKey | null> {
  const der = pkcs8Of(pem);
  if (der === null) return null;
  try {
    const key = await crypto.subtle.importKey("pkcs8", der, IMPORT[algorithm], false, ["sign"]);
    await crypto.subtle.sign(SIGN[algorithm], key, new Uint8Array(1));
    return key;
  } catch {
    return null;
  }
}

/** `header.claims.signature`, the header's `alg` set here. */
export async function signJwt(
  key: CryptoKey,
  algorithm: JwtAlgorithm,
  header: Record<string, unknown>,
  claims: Record<string, unknown>,
): Promise<string> {
  const input = `${part({ alg: algorithm, ...header })}.${part(claims)}`;
  const signature = new Uint8Array(await crypto.subtle.sign(SIGN[algorithm], key, new TextEncoder().encode(input)));
  return `${input}.${base64url(signature)}`;
}
