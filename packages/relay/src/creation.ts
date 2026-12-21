/**
 * What a device proves over to create a space (`POST /v1/sync/space`) or, joining one, to attest itself (`POST
 * /v1/sync/join/claim`): the server's challenge, which names a space id, and the hash of the device's token T. So a proof creates
 * only that space, once, and only for the device that holds T. Each step has its own label, so a proof made to join can't create
 * the space its challenge names, nor the other way round. The device hashes this text and hands the hash to App Attest as its
 * client data, or does its work over it (`open`); the server checks the same bytes.
 */
import { base64url } from "@studium-autopilot/connector/client";
import type { RelayPlatform } from "./platform";

type Hashing = { crypto: Pick<RelayPlatform["crypto"], "sha256">; utf8Encode: RelayPlatform["utf8Encode"] };

const tokenHash = async (platform: Hashing, token: string) =>
  base64url(await platform.crypto.sha256(platform.utf8Encode(token)));

export async function spaceClientData(platform: Hashing, challenge: string, token: string): Promise<string> {
  return `studium-autopilot relay space v1\n${challenge}\n${await tokenHash(platform, token)}`;
}

export async function joinClientData(platform: Hashing, challenge: string, token: string): Promise<string> {
  return `studium-autopilot relay join v1\n${challenge}\n${await tokenHash(platform, token)}`;
}
