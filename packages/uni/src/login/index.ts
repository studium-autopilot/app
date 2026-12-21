export type { Credentials, Login, LoginOutcome } from "./types";
export { INITIAL_LOGIN_STATE, decideAttempt, recordOutcome, type LoginState, type Trigger } from "./policy";
export { attemptLogin, verifyCredentials, type LoginAttempt, type LoginStateStore } from "./attempt";
export { shibbolethPasswordLogin } from "./shibboleth";
export {
  fetchFeed,
  renewFeedLink,
  type FeedFetch,
  type FeedId,
  type FeedRead,
  type FeedRenewalStore,
  type RenewResult,
} from "./feeds";
