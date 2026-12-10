/**
 * The relay's HTTP names both sides use (docs/relay.md › Routes): the routes' prefix on the connector's host, and the header a PUT
 * carries the file's sealed name in (`sealName`), so the body is the sealed file alone.
 */
export const SYNC_PREFIX = "/v1/sync/";
export const NAME_HEADER = "x-relay-name";
