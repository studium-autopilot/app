/** Rule 10: open spaces keep to their share of the day on workerd's own D1 and R2, by whose rows the relay counts them. */
import { openSuite } from "../../../packages/relay/src/testing/suites/open";
import { miniflareWorld } from "./testingRelay";

openSuite("Miniflare", miniflareWorld);
