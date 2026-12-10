/**
 * University access: configuration, errors, transport and session, ILIAS, login, Alma and the Studierendenwerk's meal plans;
 * each folder's `index.ts` names its public part. The HTML parser stays internal; only the readers' result type is public. Spec:
 * docs/uni-access.md.
 */
export * from "./config";
export * from "./errors";
export * from "./http";
export type { Read, ReadFailed, ReadFailure, ReadOk } from "./html/read";
export * from "./ilias";
export * from "./login";
export * from "./alma";
export * from "./mensa";
export * from "./mail";
/**
 * The page readers the Windows app's main process needs to judge the answer to a login POST it sent with the stored password
 * (apps/desktop, docs/desktop.md › Login rules): the same classification the login flows use, so both sides agree.
 */
export { parseHtml, type ElementNode } from "./html/tree";
export { classifyIliasPage, type IliasPageKind } from "./ilias/pageKind";
export { almaPageKind, classifyAlmaLoginFailure } from "./alma/pages";
export { ALMA_BRAKES } from "./alma/session";
export { unavailableStatus } from "./http/session";
