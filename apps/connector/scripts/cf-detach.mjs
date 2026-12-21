#!/usr/bin/env node
/**
 * Detaches <worker>'s Workers Custom Domain on <hostname> (Cloudflare's Detach Worker Domain, `DELETE
 * /accounts/<account>/workers/domains/<id>`, Workers Scripts Write), for `rollback-phase3.sh` before it deletes the
 * Worker: `wrangler delete` leaves the domain, and one left behind a deleted Worker can keep a DNS record that neither the
 * dashboard nor the API removes. A domain on <hostname> that is another Worker's stays. Reads the domains again afterwards and
 * prints {detached: n}; exit 1 when Cloudflare refuses or fails, or when <worker> still has a domain there. The login and its
 * token are `cf-api.mjs`'s.
 *   node cf-detach.mjs <hostname> <worker>
 */
import { account, customDomains, remove } from "./cf-api.mjs";

const [hostname, worker, ...extra] = process.argv.slice(2);
if (!hostname || !worker || extra.length > 0) {
  console.error("usage: cf-detach.mjs <hostname> <worker>");
  process.exit(2);
}
const mine = async () =>
  (await customDomains(hostname)).filter((domain) => domain.hostname === hostname && domain.service === worker);

const attached = await mine();
for (const domain of attached)
  await remove(`/accounts/${await account()}/workers/domains/${encodeURIComponent(domain.id)}`);
if ((await mine()).length > 0) {
  console.error(`${hostname} is still ${worker}'s custom domain after the detach`);
  process.exit(1);
}
console.log(JSON.stringify({ detached: attached.length }));
