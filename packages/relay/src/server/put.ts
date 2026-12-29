/**
 * `PUT /v1/sync/files/<pathId>`: a whole sealed file, replaced by claim → R2 → confirm (`claim.ts`, `settle.ts`). The request
 * names its length (`Content-Length`, a length sealing makes, at most 4 MB) and the file's sealed name (`x-relay-name`); the body
 * is never read here, the bucket streams it to R2 at exactly that length and aborts it at the claim's deadline. The answer is the
 * file's new version, how many uploads the device has left today (`left`: it hurries only while there are plenty) and the space's `list_seq`, so the device marks its own file read and takes the ETag only when it is one
 * above the one it held (design §4). The body goes to its version's own key, so a reader of the version before keeps its bytes
 * until the confirm; the version it replaced is deleted after it. A refused claim never touches R2; a failed upload is released
 * under `waitUntil`, so a client that left can't stop it.
 */
import { fromBase64url } from "@studium-autopilot/connector/client";
import { BOX_OVERHEAD } from "../box";
import { isSealedFileLength } from "../envelope";
import { isPathId, NAME_BYTES } from "../names";
import { NAME_HEADER } from "../protocol";
import { authenticate } from "./auth";
import { claimFile } from "./claim";
import type { RelayDeps, RequestContext } from "./deps";
import { json, refusal, type RelayRequest, type RelayResponse } from "./http";
import { LIMITS } from "./limits";
import { ring } from "./live";
import { confirmClaim, dropIfUnowned, dropReplaced, releaseClaim } from "./settle";
import { objectKey } from "./storage";

const isSealedName = (value: string | null): value is string =>
  value !== null && value.length < 400 && fromBase64url(value)?.length === BOX_OVERHEAD + NAME_BYTES;

function lengthOf(request: RelayRequest): number | null {
  const declared = request.header("content-length")?.trim() ?? "";
  return /^\d{1,10}$/.test(declared) ? Number(declared) : null;
}

export async function putRoute(
  deps: RelayDeps,
  request: RelayRequest,
  pathId: string,
  context: RequestContext,
): Promise<RelayResponse> {
  const auth = await authenticate(deps, request, { touch: false });
  if (auth.kind === "refused") return auth.response;
  if (!isPathId(pathId)) return refusal(400, "invalid_path");
  const length = lengthOf(request);
  if (length === null) return refusal(411, "length_required");
  if (length > LIMITS.fileBytes) return refusal(413, "too_large", { max: LIMITS.fileBytes });
  if (!isSealedFileLength(length)) return refusal(400, "invalid_length");
  const name = request.header(NAME_HEADER);
  if (!isSealedName(name)) return refusal(400, "invalid_name");
  if (request.body === null) return refusal(400, "invalid_request");

  const { space, slot } = auth.device;
  const claim = await claimFile(deps, { space, slot, path: pathId, size: length });
  if (claim.kind === "refused") return claim.response;
  const key = objectKey(space, pathId, claim.version);
  if (!(await deps.bucket.put(key, request.body, length, claim.version, claim.until))) {
    context.waitUntil(
      releaseClaim(deps, space, pathId, claim.version).catch(() => deps.log({ relay: "release_failed" })),
    );
    return refusal(400, "upload_failed");
  }
  const confirmed = await confirmClaim(deps, space, pathId, claim.version, length, name, slot);
  if (confirmed === null) {
    context.waitUntil(
      dropIfUnowned(deps, space, pathId, claim.version).catch(() => deps.log({ relay: "drop_failed" })),
    );
    return refusal(409, "claim_lost");
  }
  const { listSeq, replaced, others } = confirmed;
  if (others > 0) ring(deps, context, (live) => live.changed(space, slot, listSeq));
  if (replaced !== null && replaced !== claim.version) {
    context.waitUntil(dropReplaced(deps, space, pathId, replaced).catch(() => deps.log({ relay: "drop_failed" })));
  }
  return json(200, { version: claim.version, list_seq: listSeq, left: claim.left });
}
