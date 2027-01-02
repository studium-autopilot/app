/** The bytes of a file that is served with the app itself (never another host's); null where it isn't there. */
export async function assetBytes(address: string): Promise<Uint8Array | null> {
  const { protocol, host } = new URL(address);
  if (protocol !== location.protocol || host !== location.host) return null;
  const response = await fetch(address).catch(() => null);
  return response?.ok ? new Uint8Array(await response.arrayBuffer()) : null;
}
