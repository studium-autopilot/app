#!/usr/bin/env node
/**
 * Read-only questions to Cloudflare's API with the PC's wrangler login (`cf-api.mjs`, which keeps the token in this process),
 * for what wrangler has no command for (`deploy-phase3.sh`, docs/connector.md › Deploying). It sends GET only, so it can't
 * change anything. Prints one JSON value of names and states, nothing secret:
 *   node cf-read.mjs zone <zone>            {name, status, plan, name_servers}, or {missing: true}
 *   node cf-read.mjs domain <hostname>      the Workers Custom Domains on that hostname: [{hostname, service, environment, zone_name,
 *                                           enabled, previews_enabled}] (the domain's own switches: production, version previews)
 *   node cf-read.mjs dns <zone> <hostname>  the zone's DNS records named exactly <hostname>: [{type, name, content, proxied}]
 *   node cf-read.mjs subdomain              the account's workers.dev subdomain: {subdomain}, or {missing: true} (Cloudflare's 10007)
 *   node cf-read.mjs workers-dev <worker>   whether <worker> answers on it: {enabled, previews_enabled}, or {missing: true}
 * Exit 1 when Cloudflare refuses or fails (its first error's code and message on stderr).
 */
import { account, customDomains, get } from "./cf-api.mjs";

const [question, ...rest] = process.argv.slice(2);
// Cloudflare's "not found" for the account's subdomain and for a Worker; wrangler reads the subdomain's the same way.
const NOT_FOUND = [10007];

async function zone(name) {
  const [found] = await get(`/zones?name=${encodeURIComponent(name)}&account.id=${await account()}`);
  return found ?? null;
}

const answers = {
  async zone(name) {
    const found = await zone(name);
    return found
      ? {
          name: found.name,
          status: found.status,
          plan: found.plan?.name ?? null,
          name_servers: found.name_servers ?? [],
        }
      : { missing: true };
  },
  async domain(hostname) {
    const domains = await customDomains(hostname);
    return domains.map((domain) => ({
      hostname: domain.hostname,
      service: domain.service,
      environment: domain.environment,
      zone_name: domain.zone_name,
      enabled: domain.enabled,
      previews_enabled: domain.previews_enabled,
    }));
  },
  async dns(zoneName, hostname) {
    const found = await zone(zoneName);
    if (!found) return { missing: true };
    const records = await get(`/zones/${found.id}/dns_records?name.exact=${encodeURIComponent(hostname)}&per_page=100`);
    return records.map((record) => ({
      type: record.type,
      name: record.name,
      content: record.content,
      proxied: record.proxied,
    }));
  },
  async subdomain() {
    const found = await get(`/accounts/${await account()}/workers/subdomain`, NOT_FOUND);
    return typeof found?.subdomain === "string" ? { subdomain: found.subdomain } : { missing: true };
  },
  async "workers-dev"(worker) {
    const found = await get(
      `/accounts/${await account()}/workers/scripts/${encodeURIComponent(worker)}/subdomain`,
      NOT_FOUND,
    );
    return found ? { enabled: found.enabled, previews_enabled: found.previews_enabled } : { missing: true };
  },
};

if (!Object.hasOwn(answers, question) || rest.length !== answers[question].length) {
  console.error(
    "usage: cf-read.mjs zone <zone> | domain <hostname> | dns <zone> <hostname> | subdomain | workers-dev <worker>",
  );
  process.exit(2);
}
console.log(JSON.stringify(await answers[question](...rest)));
